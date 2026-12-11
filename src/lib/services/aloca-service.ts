import { getRolePermissions, isSuperAdminEmail } from "@/lib/auth/permissions";
import {
  isEventAwaitingReturn,
  resolveEffectiveEventStatus,
} from "@/lib/event-status";
import { APP_VERSION } from "@/lib/format";
import type { AlocaRepository } from "@/lib/repositories/types";
import type {
  ActorContext,
  Allocation,
  AllocationPosition,
  Company,
  CompanyMember,
  DashboardData,
  EnrichedAllocation,
  EnrichedEquipmentLoan,
  EnrichedMovementLog,
  EnrichedScheduledMove,
  Equipment,
  EquipmentStatus,
  EquipmentWithAvailability,
  EventDetail,
  EventLocation,
  EventRecord,
  EventStatus,
  EventSummary,
  MemberStatus,
  PendenciesData,
  PendingLoanItem,
  ReturnCondition,
  ScheduledMove,
  StockLocation,
  StockLocationAllocationRef,
  StockLocationLoanRef,
  StockLocationWithStats,
  TrackingType,
  UserRole,
} from "@/types/domain";

export class DomainError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "DomainError";
    this.statusCode = statusCode;
  }
}

export class AlocaService {
  constructor(
    private readonly repo: AlocaRepository,
    private readonly actor: ActorContext
  ) {}

  get storageMode(): "supabase" | "local" {
    return this.repo.mode;
  }

  private get perms() {
    return getRolePermissions(this.actor.role);
  }

  private requirePermission(allowed: boolean, actionDescription: string): void {
    if (!allowed) {
      throw new DomainError(
        `Acesso negado: seu perfil (${this.actor.role}) não tem permissão para ${actionDescription}.`,
        403
      );
    }
  }

  private performer(input?: string | null): string {
    return input?.trim() || this.actor.fullName || this.actor.email || "Operador";
  }

  /**
   * Synchronizes event statuses against the current timestamp:
   * - planned within [start_date, end_date] -> active
   * - planned/active after end_date -> completed (awaiting equipment return if items remain)
   * Always returns accurate statuses in-memory for all roles (including operators)
   * and persists updates to the database when the actor has permission to manage events.
   */
  private async syncEventStatuses(events: EventRecord[]): Promise<EventRecord[]> {
    const now = new Date();
    const updates: Array<{ id: string; nextStatus: EventStatus }> = [];

    const synced = events.map((ev) => {
      const nextStatus = resolveEffectiveEventStatus(ev, now);
      if (nextStatus !== ev.status) {
        updates.push({ id: ev.id, nextStatus });
        return { ...ev, status: nextStatus };
      }
      return ev;
    });

    if (updates.length > 0 && this.perms.canManageEvents) {
      await Promise.allSettled(
        updates.map(({ id, nextStatus }) =>
          this.repo.updateEvent(id, { status: nextStatus })
        )
      );
    }

    return synced;
  }

  // ---------------------------------------------------------------------------
  // Companies (Admin manages; Supervisors can list partner companies for transfer/loan)
  // ---------------------------------------------------------------------------
  async listCompanies(): Promise<Company[]> {
    return this.repo.listCompanies();
  }

  async createCompany(input: {
    name: string;
    document?: string | null;
  }): Promise<Company> {
    this.requirePermission(this.perms.canManageCompanies, "cadastrar empresas");
    return this.repo.createCompanyWithAdmin({
      name: input.name.trim(),
      document: input.document?.trim() || null,
      adminUserId: this.actor.userId,
      adminEmail: this.actor.email,
      adminFullName: this.actor.fullName,
    });
  }

  async updateCompany(
    id: string,
    patch: { name?: string; document?: string | null }
  ): Promise<Company> {
    this.requirePermission(this.perms.canManageCompanies, "editar empresas");
    const existing = await this.repo.getCompanyById(id);
    if (!existing) throw new DomainError("Empresa não encontrada.", 404);
    return this.repo.updateCompany(id, {
      name: patch.name?.trim() ?? existing.name,
      document:
        patch.document !== undefined
          ? patch.document?.trim() || null
          : existing.document,
    });
  }

  async deleteCompany(id: string): Promise<void> {
    this.requirePermission(
      this.perms.canManageCompanies && this.perms.canDelete,
      "excluir empresas"
    );
    if (id === this.actor.companyId) {
      throw new DomainError(
        "Troque para outra empresa ativa antes de excluir esta empresa.",
        409
      );
    }
    await this.repo.deleteCompany(id);
  }

  // ---------------------------------------------------------------------------
  // Company Members / Users (Admin only for mutations)
  // ---------------------------------------------------------------------------
  async listMembers(): Promise<CompanyMember[]> {
    return this.repo.listMembers(this.actor.companyId);
  }

  async createMember(input: {
    email: string;
    full_name: string;
    role: UserRole;
  }): Promise<CompanyMember> {
    this.requirePermission(this.perms.canManageUsers, "cadastrar usuários");
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.repo.listMembers(this.actor.companyId);
    if (existing.some((m) => m.email.toLowerCase() === normalizedEmail)) {
      throw new DomainError(
        `O e-mail "${normalizedEmail}" já está cadastrado nesta empresa.`,
        409
      );
    }

    return this.repo.createMember({
      company_id: this.actor.companyId,
      user_id: null,
      email: normalizedEmail,
      full_name: input.full_name.trim(),
      role: input.role,
      status: "invited",
    });
  }

  async updateMember(
    id: string,
    patch: { full_name?: string; role?: UserRole; status?: MemberStatus }
  ): Promise<CompanyMember> {
    this.requirePermission(this.perms.canManageUsers, "editar usuários");
    const target = await this.repo.getMemberById(id);
    if (!target || target.company_id !== this.actor.companyId) {
      throw new DomainError("Usuário não encontrado nesta empresa.", 404);
    }

    if (isSuperAdminEmail(target.email)) {
      if (patch.role && patch.role !== "admin") {
        throw new DomainError(
          "O nível de acesso do usuário Super (yale.brasileiro@gmail.com) não pode ser alterado.",
          403
        );
      }
      if (patch.status && patch.status === "inactive") {
        throw new DomainError(
          "O usuário Super (yale.brasileiro@gmail.com) não pode ser inativado.",
          403
        );
      }
    }

    const members = await this.repo.listMembers(this.actor.companyId);
    const activeAdmins = members.filter(
      (m) => m.role === "admin" && m.status === "active"
    );
    const losingAdmin =
      target.role === "admin" &&
      target.status === "active" &&
      ((patch.role && patch.role !== "admin") ||
        (patch.status && patch.status !== "active"));

    if (losingAdmin && activeAdmins.length <= 1) {
      throw new DomainError(
        "A empresa precisa manter pelo menos um administrador ativo.",
        409
      );
    }

    return this.repo.updateMember(id, {
      full_name: patch.full_name?.trim() ?? target.full_name,
      role: patch.role ?? target.role,
      status: patch.status ?? target.status,
    });
  }

  async deleteMember(id: string): Promise<void> {
    this.requirePermission(
      this.perms.canManageUsers && this.perms.canDelete,
      "excluir usuários"
    );
    const target = await this.repo.getMemberById(id);
    if (!target || target.company_id !== this.actor.companyId) {
      throw new DomainError("Usuário não encontrado nesta empresa.", 404);
    }
    if (isSuperAdminEmail(target.email)) {
      throw new DomainError(
        "O usuário Super (yale.brasileiro@gmail.com) não pode ser excluído.",
        403
      );
    }
    if (target.user_id === this.actor.userId) {
      throw new DomainError("Você não pode remover o seu próprio acesso.", 409);
    }
    await this.repo.deleteMember(id);
  }

  // ---------------------------------------------------------------------------
  // Stock Locations (Admin only for CRUD)
  // ---------------------------------------------------------------------------
  async listStockLocations(): Promise<StockLocationWithStats[]> {
    const [
      locations,
      equipments,
      activeAllocs,
      activeLoans,
      events,
      eventLocations,
      companies,
    ] = await Promise.all([
      this.repo.listStockLocations(this.actor.companyId),
      this.repo.listEquipments(this.actor.companyId),
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        statuses: ["reserved", "allocated"],
      }),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        status: "active",
      }),
      this.repo.listEvents(this.actor.companyId),
      this.repo.listLocations(this.actor.companyId),
      this.repo.listCompanies(),
    ]);

    const ownActiveEquipments = equipments.filter(
      (e) => e.company_id === this.actor.companyId && e.status !== "retired"
    );
    const eqMap = new Map(ownActiveEquipments.map((e) => [e.id, e]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const eventLocMap = new Map(eventLocations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    return locations.map((loc) => {
      const locNameLower = loc.name.trim().toLowerCase();
      const locEquipments = ownActiveEquipments.filter(
        (e) =>
          e.stock_location_id === loc.id ||
          (!e.stock_location_id &&
            e.base_location.trim().toLowerCase() === locNameLower)
      );
      const eqIds = new Set(locEquipments.map((e) => e.id));

      const totalUnits = locEquipments.reduce(
        (sum, e) => sum + e.total_quantity,
        0
      );

      const toAllocRef = (
        a: (typeof activeAllocs)[number]
      ): StockLocationAllocationRef => {
        const eq = eqMap.get(a.equipment_id);
        return {
          allocation_id: a.id,
          equipment_id: a.equipment_id,
          equipment_code: eq?.code ?? "—",
          equipment_name: eq?.name ?? "Equipamento",
          event_id: a.event_id,
          event_name: eventMap.get(a.event_id)?.name ?? "Evento",
          location_name: eventLocMap.get(a.current_location_id)?.name ?? "Local",
          quantity: a.quantity,
          status: a.status as "reserved" | "allocated",
        };
      };

      const reservedDetails = activeAllocs
        .filter((a) => a.status === "reserved" && eqIds.has(a.equipment_id))
        .map(toAllocRef);

      const inEventsDetails = activeAllocs
        .filter((a) => a.status === "allocated" && eqIds.has(a.equipment_id))
        .map(toAllocRef);

      const ownOutgoingLoans = activeLoans.filter(
        (l) =>
          l.owner_company_id === this.actor.companyId &&
          eqIds.has(l.equipment_id)
      );

      const toLoanRef = (
        l: (typeof activeLoans)[number]
      ): StockLocationLoanRef => {
        const eq = eqMap.get(l.equipment_id);
        const borrowerName =
          l.borrower_type === "user"
            ? l.borrower_user_name || "Usuário"
            : (l.borrower_company_id
                ? companyMap.get(l.borrower_company_id)?.name
                : null) ?? "Empresa";
        return {
          loan_id: l.id,
          equipment_id: l.equipment_id,
          equipment_code: eq?.code ?? "—",
          equipment_name: eq?.name ?? "Equipamento",
          borrower_type: l.borrower_type,
          borrower_name: borrowerName,
          borrower_email: l.borrower_user_email ?? null,
          quantity: l.quantity,
          expected_return_date: l.expected_return_date,
          created_at: l.created_at,
        };
      };

      const loanedUsersDetails = ownOutgoingLoans
        .filter((l) => l.borrower_type === "user")
        .map(toLoanRef);

      const cededCompaniesDetails = ownOutgoingLoans
        .filter((l) => l.borrower_type === "company")
        .map(toLoanRef);

      return {
        ...loc,
        equipment_records_count: locEquipments.length,
        total_units: totalUnits,
        in_events_units: inEventsDetails.reduce((s, x) => s + x.quantity, 0),
        reserved_units: reservedDetails.reduce((s, x) => s + x.quantity, 0),
        loaned_users_units: loanedUsersDetails.reduce(
          (s, x) => s + x.quantity,
          0
        ),
        ceded_companies_units: cededCompaniesDetails.reduce(
          (s, x) => s + x.quantity,
          0
        ),
        reserved_details: reservedDetails,
        in_events_details: inEventsDetails,
        loaned_users_details: loanedUsersDetails,
        ceded_companies_details: cededCompaniesDetails,
      };
    });
  }

  async createStockLocation(input: {
    name: string;
    address?: string | null;
    description?: string | null;
  }): Promise<StockLocation> {
    this.requirePermission(
      this.perms.canManageStockLocations,
      "cadastrar locais de estoque"
    );
    const existing = await this.repo.listStockLocations(this.actor.companyId);
    if (
      existing.some(
        (s) => s.name.trim().toLowerCase() === input.name.trim().toLowerCase()
      )
    ) {
      throw new DomainError(
        `Já existe um local de estoque chamado "${input.name.trim()}".`,
        409
      );
    }
    return this.repo.createStockLocation({
      company_id: this.actor.companyId,
      name: input.name.trim(),
      address: input.address?.trim() || null,
      description: input.description?.trim() || null,
    });
  }

  async updateStockLocation(
    id: string,
    patch: { name?: string; address?: string | null; description?: string | null }
  ): Promise<StockLocation> {
    this.requirePermission(
      this.perms.canManageStockLocations,
      "editar locais de estoque"
    );
    const loc = await this.repo.getStockLocationById(id);
    if (!loc || loc.company_id !== this.actor.companyId) {
      throw new DomainError("Local de estoque não encontrado.", 404);
    }
    return this.repo.updateStockLocation(id, {
      name: patch.name?.trim() ?? loc.name,
      address:
        patch.address !== undefined
          ? patch.address?.trim() || null
          : loc.address,
      description:
        patch.description !== undefined
          ? patch.description?.trim() || null
          : loc.description,
    });
  }

  async deleteStockLocation(id: string): Promise<void> {
    this.requirePermission(
      this.perms.canManageStockLocations && this.perms.canDelete,
      "excluir locais de estoque"
    );
    const loc = await this.repo.getStockLocationById(id);
    if (!loc || loc.company_id !== this.actor.companyId) {
      throw new DomainError("Local de estoque não encontrado.", 404);
    }
    await this.repo.deleteStockLocation(id);
  }

  // ---------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------
  async getDashboard(): Promise<DashboardData> {
    const [equipments, rawEvents, locations, activeAllocs, activeLoans, allLogs, companies] =
      await Promise.all([
        this.repo.listEquipments(this.actor.companyId),
        this.repo.listEvents(this.actor.companyId),
        this.repo.listLocations(this.actor.companyId),
        this.repo.listAllocations({
          companyId: this.actor.companyId,
          statuses: ["reserved", "allocated"],
        }),
        this.repo.listLoans({
          companyId: this.actor.companyId,
          status: "active",
        }),
        this.repo.listMovementLogs({ companyId: this.actor.companyId }),
        this.repo.listCompanies(),
      ]);

    const events = await this.syncEventStatuses(rawEvents);
    const company = companies.find((c) => c.id === this.actor.companyId) ?? null;
    const recentLogs = allLogs.slice(0, 12);

    const ownEquipments = equipments.filter(
      (e) => e.company_id === this.actor.companyId
    );
    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const totalUnits = ownEquipments
      .filter((e) => e.status !== "retired")
      .reduce((acc, e) => acc + e.total_quantity, 0);

    const reservedUnits = activeAllocs
      .filter((a) => a.status === "reserved")
      .reduce((acc, a) => acc + a.quantity, 0);

    const allocatedUnits = activeAllocs
      .filter((a) => a.status === "allocated")
      .reduce((acc, a) => acc + a.quantity, 0);

    const loanedOutUnits = activeLoans
      .filter((l) => l.owner_company_id === this.actor.companyId)
      .reduce((acc, l) => acc + l.quantity, 0);

    const availableUnits = ownEquipments
      .filter((e) => e.status === "available")
      .reduce((acc, e) => {
        const committed = activeAllocs
          .filter((a) => a.equipment_id === e.id)
          .reduce((sum, a) => sum + a.quantity, 0);
        const loaned = activeLoans
          .filter(
            (l) =>
              l.equipment_id === e.id &&
              l.owner_company_id === this.actor.companyId
          )
          .reduce((sum, l) => sum + l.quantity, 0);
        return acc + Math.max(0, e.total_quantity - committed - loaned);
      }, 0);

    const allEventSummaries: EventSummary[] = events.map((event) => {
      const evLocations = locations.filter((l) => l.event_id === event.id);
      const evAllocs = activeAllocs.filter((a) => a.event_id === event.id);
      const reserved = evAllocs
        .filter((a) => a.status === "reserved")
        .reduce((sum, a) => sum + a.quantity, 0);
      const allocated = evAllocs.filter((a) => a.status === "allocated");
      const allocatedUnitsCount = allocated.reduce(
        (sum, a) => sum + a.quantity,
        0
      );
      const uniqueEqIds = new Set(allocated.map((a) => a.equipment_id));
      const pendingReturnUnits = reserved + allocatedUnitsCount;
      return {
        ...event,
        locations_count: evLocations.length,
        reserved_units_count: reserved,
        allocated_items_count: uniqueEqIds.size,
        allocated_units_count: allocatedUnitsCount,
        pending_return_units_count: pendingReturnUnits,
        awaiting_return: isEventAwaitingReturn(event.status, pendingReturnUnits),
      };
    });

    const priorityRank = (ev: EventSummary) => {
      if (ev.awaiting_return) return 0;
      if (ev.status === "active") return 1;
      return 2;
    };

    const summaries: EventSummary[] = allEventSummaries
      .filter(
        (e) => e.awaiting_return || e.status === "active" || e.status === "planned"
      )
      .sort((a, b) => {
        const diff = priorityRank(a) - priorityRank(b);
        if (diff !== 0) return diff;
        return (
          new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
        );
      });

    return {
      storage_mode: this.repo.mode,
      app_version: APP_VERSION,
      company_name: company?.name ?? "Empresa",
      role: this.actor.role,
      kpis: {
        total_equipment_records: ownEquipments.length,
        total_units: totalUnits,
        reserved_units: reservedUnits,
        allocated_units: allocatedUnits,
        loaned_out_units: loanedOutUnits,
        available_units: availableUnits,
        maintenance_records: ownEquipments.filter(
          (e) => e.status === "maintenance"
        ).length,
        active_events: events.filter((e) => e.status === "active").length,
        planned_events: events.filter((e) => e.status === "planned").length,
        awaiting_return_events: allEventSummaries.filter((e) => e.awaiting_return)
          .length,
        total_movements: allLogs.length,
      },
      active_and_upcoming_events: summaries,
      recent_movements: this.enrichLogs(
        recentLogs,
        equipmentMap,
        eventMap,
        locationMap,
        companyMap
      ),
    };
  }

  // ---------------------------------------------------------------------------
  // Pendencies (Central de Pendências de Devolução)
  // ---------------------------------------------------------------------------
  async getPendencies(): Promise<PendenciesData> {
    const canSeeLoans = this.perms.canLoanBetweenCompanies;
    const [equipments, rawEvents, locations, activeAllocs, activeLoans, companies] =
      await Promise.all([
        this.repo.listEquipments(this.actor.companyId),
        this.repo.listEvents(this.actor.companyId),
        this.repo.listLocations(this.actor.companyId),
        this.repo.listAllocations({
          companyId: this.actor.companyId,
          statuses: ["reserved", "allocated"],
        }),
        canSeeLoans
          ? this.repo.listLoans({
              companyId: this.actor.companyId,
              status: "active",
            })
          : Promise.resolve([]),
        this.repo.listCompanies(),
      ]);

    const events = await this.syncEventStatuses(rawEvents);
    const nowMs = Date.now();

    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    // 1. Eventos concluídos com equipamentos ainda alocados ou reservados (aguardando recolha)
    const eventReturns: EnrichedAllocation[] = activeAllocs
      .map((alloc) => {
        const event = eventMap.get(alloc.event_id);
        const equipment = equipmentMap.get(alloc.equipment_id);
        const location = locationMap.get(alloc.current_location_id);
        if (!event || !equipment || !location) return null;
        if (event.status !== "completed") return null;
        return { ...alloc, equipment, event, location };
      })
      .filter((item): item is EnrichedAllocation => item !== null)
      .sort(
        (a, b) =>
          new Date(a.event.end_date).getTime() -
          new Date(b.event.end_date).getTime()
      );

    // 2. Empréstimos a usuários e Cessões entre empresas pendentes de devolução
    const enrichedActiveLoans: PendingLoanItem[] = activeLoans.map((loan) => {
      const eq = equipmentMap.get(loan.equipment_id);
      const ownerName =
        companyMap.get(loan.owner_company_id)?.name ?? "Empresa";
      const borrowerCompanyName = loan.borrower_company_id
        ? companyMap.get(loan.borrower_company_id)?.name ?? "Empresa"
        : null;
      const borrowerDisplayName =
        loan.borrower_type === "user"
          ? loan.borrower_user_name || "Usuário"
          : borrowerCompanyName ?? "Empresa";
      const isOverdue = Boolean(
        loan.expected_return_date &&
          new Date(loan.expected_return_date).getTime() < nowMs
      );

      return {
        ...loan,
        equipment_code: eq?.code ?? "—",
        equipment_name: eq?.name ?? "Equipamento",
        equipment_tracking_type: eq?.tracking_type ?? "unique",
        owner_company_name: ownerName,
        borrower_company_name: borrowerCompanyName,
        borrower_display_name: borrowerDisplayName,
        direction:
          loan.owner_company_id === this.actor.companyId
            ? "outgoing"
            : "incoming",
        is_overdue: isOverdue,
      };
    });

    const sortLoans = (a: PendingLoanItem, b: PendingLoanItem) => {
      if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
      const aDate = a.expected_return_date
        ? new Date(a.expected_return_date).getTime()
        : Number.MAX_SAFE_INTEGER;
      const bDate = b.expected_return_date
        ? new Date(b.expected_return_date).getTime()
        : Number.MAX_SAFE_INTEGER;
      if (aDate !== bDate) return aDate - bDate;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    };

    const userLoans = enrichedActiveLoans
      .filter((l) => l.borrower_type === "user")
      .sort(sortLoans);
    const companyLoans = enrichedActiveLoans
      .filter((l) => l.borrower_type === "company")
      .sort(sortLoans);

    const eventUnits = eventReturns.reduce((s, a) => s + a.quantity, 0);
    const userLoanUnits = userLoans.reduce((s, l) => s + l.quantity, 0);
    const companyLoanUnits = companyLoans.reduce((s, l) => s + l.quantity, 0);

    // Eventos concluídos já passaram do término (são pendências imediatas de recolha)
    // + empréstimos/cessões cujo prazo previsto já venceu
    const overdueItems =
      eventReturns.length +
      userLoans.filter((l) => l.is_overdue).length +
      companyLoans.filter((l) => l.is_overdue).length;

    return {
      summary: {
        total_items:
          eventReturns.length + userLoans.length + companyLoans.length,
        total_units: eventUnits + userLoanUnits + companyLoanUnits,
        event_items: eventReturns.length,
        event_units: eventUnits,
        user_loan_items: userLoans.length,
        user_loan_units: userLoanUnits,
        company_loan_items: companyLoans.length,
        company_loan_units: companyLoanUnits,
        overdue_items: overdueItems,
      },
      event_returns: eventReturns,
      user_loans: userLoans,
      company_loans: companyLoans,
    };
  }

  // ---------------------------------------------------------------------------
  // Equipments
  // ---------------------------------------------------------------------------
  async listEquipmentsWithAvailability(): Promise<EquipmentWithAvailability[]> {
    const [equipments, activeAllocs, rawEvents, locations, activeLoans, companies] =
      await Promise.all([
        this.repo.listEquipments(this.actor.companyId),
        this.repo.listAllocations({
          companyId: this.actor.companyId,
          statuses: ["reserved", "allocated"],
        }),
        this.repo.listEvents(this.actor.companyId),
        this.repo.listLocations(this.actor.companyId),
        this.repo.listLoans({
          companyId: this.actor.companyId,
          status: "active",
        }),
        this.repo.listCompanies(),
      ]);

    const events = await this.syncEventStatuses(rawEvents);
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const result = equipments.map((equipment) => {
      const isBorrowed = equipment.company_id !== this.actor.companyId;
      const eqAllocs = activeAllocs.filter(
        (a) => a.equipment_id === equipment.id
      );
      const reservedQty = eqAllocs
        .filter((a) => a.status === "reserved")
        .reduce((sum, a) => sum + a.quantity, 0);
      const allocatedQty = eqAllocs
        .filter((a) => a.status === "allocated")
        .reduce((sum, a) => sum + a.quantity, 0);

      const outgoingLoans = activeLoans.filter(
        (l) =>
          l.equipment_id === equipment.id &&
          l.owner_company_id === this.actor.companyId
      );
      const loanedOutQty = outgoingLoans.reduce(
        (sum, l) => sum + l.quantity,
        0
      );

      const incomingLoans = activeLoans.filter(
        (l) =>
          l.equipment_id === equipment.id &&
          l.borrower_company_id === this.actor.companyId
      );
      const borrowedQty = incomingLoans.reduce((sum, l) => sum + l.quantity, 0);

      const capacity = isBorrowed ? borrowedQty : equipment.total_quantity;
      const availableQty =
        equipment.status === "available"
          ? Math.max(
              0,
              capacity -
                reservedQty -
                allocatedQty -
                (isBorrowed ? 0 : loanedOutQty)
            )
          : 0;

      const positions: AllocationPosition[] = eqAllocs.map((a) => {
        const ev = eventMap.get(a.event_id);
        const loc = locationMap.get(a.current_location_id);
        return {
          allocation_id: a.id,
          event_id: a.event_id,
          event_name: ev?.name ?? "Evento",
          event_status: ev?.status ?? "planned",
          location_id: a.current_location_id,
          location_name: loc?.name ?? "Local",
          quantity: a.quantity,
          status: a.status,
          allocated_at: a.allocated_at,
        };
      });

      return {
        ...equipment,
        is_borrowed: isBorrowed,
        owner_company_name: isBorrowed
          ? companyMap.get(equipment.company_id)?.name ?? "Empresa Parceira"
          : undefined,
        borrowed_quantity: borrowedQty,
        loaned_out_quantity: loanedOutQty,
        reserved_quantity: reservedQty,
        allocated_quantity: allocatedQty,
        available_quantity: availableQty,
        active_positions: positions,
        active_loans_out: outgoingLoans.map((l) => ({
          loan_id: l.id,
          borrower_type: l.borrower_type,
          borrower_company_id: l.borrower_company_id,
          borrower_name:
            l.borrower_type === "user"
              ? l.borrower_user_name || "Usuário"
              : (l.borrower_company_id
                  ? companyMap.get(l.borrower_company_id)?.name
                  : null) ?? "Empresa",
          quantity: l.quantity,
          expected_return_date: l.expected_return_date,
        })),
      };
    });

    // Operador visualiza apenas equipamentos com reserva ou alocação ativa
    if (this.actor.role === "operator") {
      return result.filter(
        (eq) => eq.reserved_quantity > 0 || eq.allocated_quantity > 0
      );
    }

    return result;
  }

  async getEquipmentDetail(id: string): Promise<{
    equipment: EquipmentWithAvailability;
    movements: EnrichedMovementLog[];
  }> {
    const [rawEquipment, activeAllocs, activeLoans, logs, rawEvents, locations, companies] =
      await Promise.all([
        this.repo.getEquipmentById(id),
        this.repo.listAllocations({
          companyId: this.actor.companyId,
          equipmentId: id,
          statuses: ["reserved", "allocated"],
        }),
        this.repo.listLoans({
          companyId: this.actor.companyId,
          equipmentId: id,
          status: "active",
        }),
        this.repo.listMovementLogs({
          companyId: this.actor.companyId,
          equipmentId: id,
        }),
        this.repo.listEvents(this.actor.companyId),
        this.repo.listLocations(this.actor.companyId),
        this.repo.listCompanies(),
      ]);

    if (!rawEquipment) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }

    const events = await this.syncEventStatuses(rawEvents);

    const incomingLoans = activeLoans.filter(
      (l) => l.borrower_company_id === this.actor.companyId
    );
    const isOwn = rawEquipment.company_id === this.actor.companyId;
    if (!isOwn && incomingLoans.length === 0) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }

    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const isBorrowed = !isOwn;
    const borrowedQty = isBorrowed
      ? incomingLoans.reduce((sum, l) => sum + l.quantity, 0)
      : 0;
    const outgoingLoans = !isBorrowed
      ? activeLoans.filter((l) => l.owner_company_id === this.actor.companyId)
      : [];
    const loanedOutQty = outgoingLoans.reduce((sum, l) => sum + l.quantity, 0);
    const reservedQty = activeAllocs
      .filter((a) => a.status === "reserved")
      .reduce((sum, a) => sum + a.quantity, 0);
    const allocatedQty = activeAllocs
      .filter((a) => a.status === "allocated")
      .reduce((sum, a) => sum + a.quantity, 0);

    const effectiveCapacity = isBorrowed ? borrowedQty : rawEquipment.total_quantity;
    const availableQty =
      rawEquipment.status === "available"
        ? Math.max(0, effectiveCapacity - reservedQty - allocatedQty - loanedOutQty)
        : 0;

    if (
      this.actor.role === "operator" &&
      reservedQty === 0 &&
      allocatedQty === 0
    ) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }

    const equipment: EquipmentWithAvailability = {
      ...rawEquipment,
      is_borrowed: isBorrowed,
      owner_company_name: isBorrowed
        ? companyMap.get(rawEquipment.company_id)?.name ?? "Empresa Parceira"
        : undefined,
      borrowed_quantity: borrowedQty,
      loaned_out_quantity: loanedOutQty,
      reserved_quantity: reservedQty,
      allocated_quantity: allocatedQty,
      available_quantity: availableQty,
      active_positions: activeAllocs.map((a) => {
        const ev = eventMap.get(a.event_id);
        const loc = locationMap.get(a.current_location_id);
        return {
          allocation_id: a.id,
          event_id: a.event_id,
          event_name: ev?.name ?? "Evento",
          event_status: ev?.status ?? "planned",
          location_id: a.current_location_id,
          location_name: loc?.name ?? "Local",
          quantity: a.quantity,
          status: a.status,
          allocated_at: a.allocated_at,
        };
      }),
      active_loans_out: outgoingLoans.map((l) => ({
        loan_id: l.id,
        borrower_type: l.borrower_type,
        borrower_company_id: l.borrower_company_id,
        borrower_name:
          l.borrower_type === "user"
            ? l.borrower_user_name || "Usuário"
            : (l.borrower_company_id
                ? companyMap.get(l.borrower_company_id)?.name
                : null) ?? "Empresa",
        quantity: l.quantity,
        expected_return_date: l.expected_return_date,
      })),
    };

    return {
      equipment,
      movements: this.enrichLogs(
        logs,
        new Map([[equipment.id, equipment]]),
        eventMap,
        locationMap,
        companyMap
      ),
    };
  }

  async createEquipment(input: {
    code: string;
    name: string;
    category: string;
    tracking_type: TrackingType;
    serial_number?: string | null;
    total_quantity: number;
    status: EquipmentStatus;
    brand?: string | null;
    model?: string | null;
    stock_location_id?: string | null;
    base_location?: string;
    notes?: string | null;
  }): Promise<Equipment> {
    this.requirePermission(
      this.perms.canManageEquipments,
      "cadastrar equipamentos"
    );
    if (input.status === "retired") {
      this.requirePermission(
        this.perms.canRetireEquipment,
        "dar baixa em equipamentos"
      );
    }

    const existing = await this.repo.getEquipmentByCode(
      this.actor.companyId,
      input.code
    );
    if (existing) {
      throw new DomainError(
        `Já existe um equipamento cadastrado com o código "${input.code}" nesta empresa.`,
        409
      );
    }

    let stockLocationId: string | null = input.stock_location_id || null;
    let baseLocationName = input.base_location?.trim() || "Depósito Central";

    if (stockLocationId) {
      const stockLoc = await this.repo.getStockLocationById(stockLocationId);
      if (!stockLoc || stockLoc.company_id !== this.actor.companyId) {
        throw new DomainError("Local de estoque inválido para esta empresa.");
      }
      baseLocationName = stockLoc.name;
    } else {
      const defaultStocks = await this.repo.listStockLocations(
        this.actor.companyId
      );
      if (defaultStocks[0] && !input.base_location?.trim()) {
        stockLocationId = defaultStocks[0].id;
        baseLocationName = defaultStocks[0].name;
      }
    }

    return this.repo.createEquipment({
      company_id: this.actor.companyId,
      stock_location_id: stockLocationId,
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category.trim(),
      tracking_type: input.tracking_type,
      serial_number:
        input.tracking_type === "unique"
          ? input.serial_number?.trim() || null
          : null,
      total_quantity:
        input.tracking_type === "unique" ? 1 : input.total_quantity,
      status: input.status,
      brand: input.brand?.trim() || null,
      model: input.model?.trim() || null,
      base_location: baseLocationName,
      notes: input.notes?.trim() || null,
    });
  }

  async updateEquipment(
    id: string,
    patch: {
      code?: string;
      name?: string;
      category?: string;
      tracking_type?: TrackingType;
      serial_number?: string | null;
      total_quantity?: number;
      status?: EquipmentStatus;
      brand?: string | null;
      model?: string | null;
      stock_location_id?: string | null;
      base_location?: string;
      notes?: string | null;
      performed_by?: string;
    }
  ): Promise<Equipment> {
    this.requirePermission(
      this.perms.canManageEquipments,
      "editar equipamentos"
    );

    const current = await this.repo.getEquipmentById(id);
    if (!current || current.company_id !== this.actor.companyId) {
      throw new DomainError(
        "Equipamento não encontrado no inventário próprio desta empresa.",
        404
      );
    }

    if (patch.status === "retired" && current.status !== "retired") {
      this.requirePermission(
        this.perms.canRetireEquipment,
        "dar baixa em equipamentos"
      );
    }

    if (
      patch.code &&
      patch.code.trim().toLowerCase() !== current.code.trim().toLowerCase()
    ) {
      const dup = await this.repo.getEquipmentByCode(
        this.actor.companyId,
        patch.code
      );
      if (dup && dup.id !== id) {
        throw new DomainError(
          `Já existe outro equipamento com o código "${patch.code}" nesta empresa.`,
          409
        );
      }
    }

    const [activeAllocs, activeLoans] = await Promise.all([
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        equipmentId: id,
        statuses: ["reserved", "allocated"],
      }),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        equipmentId: id,
        status: "active",
      }),
    ]);

    const committedQty =
      activeAllocs.reduce((sum, a) => sum + a.quantity, 0) +
      activeLoans
        .filter((l) => l.owner_company_id === this.actor.companyId)
        .reduce((sum, l) => sum + l.quantity, 0);

    const nextTrackingType = patch.tracking_type ?? current.tracking_type;
    const nextQty =
      nextTrackingType === "unique"
        ? 1
        : (patch.total_quantity ?? current.total_quantity);

    if (nextQty < committedQty) {
      throw new DomainError(
        `Não é possível reduzir a quantidade para ${nextQty}: existem ${committedQty} unidade(s) reservada(s), alocada(s) ou emprestada(s).`,
        409
      );
    }

    if (
      patch.status &&
      patch.status !== "available" &&
      patch.status !== current.status &&
      committedQty > 0
    ) {
      throw new DomainError(
        `Não é possível alterar o status para "${patch.status}" enquanto houver ${committedQty} unidade(s) em eventos ou emprestadas.`,
        409
      );
    }

    let stockLocationId =
      patch.stock_location_id !== undefined
        ? patch.stock_location_id
        : current.stock_location_id;
    let baseLocation = patch.base_location?.trim() ?? current.base_location;

    if (patch.stock_location_id) {
      const sl = await this.repo.getStockLocationById(patch.stock_location_id);
      if (!sl || sl.company_id !== this.actor.companyId) {
        throw new DomainError("Local de estoque inválido.", 400);
      }
      stockLocationId = sl.id;
      baseLocation = sl.name;
    }

    const updated = await this.repo.updateEquipment(id, {
      code: patch.code ? patch.code.trim().toUpperCase() : current.code,
      name: patch.name?.trim() ?? current.name,
      category: patch.category?.trim() ?? current.category,
      tracking_type: nextTrackingType,
      serial_number:
        nextTrackingType === "unique"
          ? patch.serial_number !== undefined
            ? patch.serial_number?.trim() || null
            : current.serial_number
          : null,
      total_quantity: nextQty,
      status: patch.status ?? current.status,
      brand:
        patch.brand !== undefined
          ? patch.brand?.trim() || null
          : current.brand,
      model:
        patch.model !== undefined
          ? patch.model?.trim() || null
          : current.model,
      stock_location_id: stockLocationId,
      base_location: baseLocation,
      notes:
        patch.notes !== undefined
          ? patch.notes?.trim() || null
          : current.notes,
    });

    if (patch.status && patch.status !== current.status) {
      await this.repo.createMovementLog({
        company_id: this.actor.companyId,
        equipment_id: id,
        action: patch.status === "retired" ? "retire" : "status_change",
        quantity: updated.total_quantity,
        from_company_id: null,
        to_company_id: null,
        from_event_id: null,
        from_location_id: null,
        to_event_id: null,
        to_location_id: null,
        performed_by: this.performer(patch.performed_by),
        notes:
          patch.status === "retired"
            ? `Baixa patrimonial efetuada (${patch.notes?.trim() || "sem observação"})`
            : `Status alterado de "${current.status}" para "${patch.status}"`,
      });
    }

    return updated;
  }

  async deleteEquipment(id: string): Promise<void> {
    this.requirePermission(this.perms.canDelete, "excluir equipamentos");
    const current = await this.repo.getEquipmentById(id);
    if (!current || current.company_id !== this.actor.companyId) {
      throw new DomainError("Equipamento não encontrado nesta empresa.", 404);
    }

    const [activeAllocs, activeLoans] = await Promise.all([
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        equipmentId: id,
        statuses: ["reserved", "allocated"],
      }),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        equipmentId: id,
        status: "active",
      }),
    ]);

    if (activeAllocs.length > 0 || activeLoans.length > 0) {
      throw new DomainError(
        "Não é possível excluir equipamento com reservas, alocações ou empréstimos ativos.",
        409
      );
    }
    await this.repo.deleteEquipment(id);
  }

  // ---------------------------------------------------------------------------
  // Transfer & Loan Between Companies (Admin & Supervisor)
  // ---------------------------------------------------------------------------
  async transferEquipmentToCompany(
    equipmentId: string,
    input: {
      to_company_id: string;
      quantity?: number;
      performed_by?: string;
      notes?: string | null;
    }
  ): Promise<{ target_equipment_id: string }> {
    this.requirePermission(
      this.perms.canTransferBetweenCompanies,
      "transferir equipamentos entre empresas"
    );

    const eq = await this.repo.getEquipmentById(equipmentId);
    if (!eq || eq.company_id !== this.actor.companyId) {
      throw new DomainError("Equipamento não pertence a esta empresa.", 404);
    }
    if (eq.status !== "available") {
      throw new DomainError(
        "Apenas equipamentos operacionais podem ser transferidos.",
        409
      );
    }
    if (input.to_company_id === this.actor.companyId) {
      throw new DomainError(
        "Escolha uma empresa de destino diferente da atual."
      );
    }

    const destCompany = await this.repo.getCompanyById(input.to_company_id);
    if (!destCompany) {
      throw new DomainError("Empresa de destino não encontrada.", 404);
    }

    const [activeAllocs, activeLoans] = await Promise.all([
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        equipmentId,
        statuses: ["reserved", "allocated"],
      }),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        equipmentId,
        status: "active",
      }),
    ]);

    const committed =
      activeAllocs.reduce((sum, a) => sum + a.quantity, 0) +
      activeLoans
        .filter((l) => l.owner_company_id === this.actor.companyId)
        .reduce((sum, l) => sum + l.quantity, 0);
    const available = eq.total_quantity - committed;
    const qty =
      eq.tracking_type === "unique" ? 1 : (input.quantity ?? available);

    if (qty < 1 || qty > available) {
      throw new DomainError(
        `Quantidade indisponível para transferência. Livre na base: ${available}.`,
        409
      );
    }

    const targetId = await this.repo.transferEquipmentBetweenCompanies({
      equipmentId,
      toCompanyId: input.to_company_id,
      quantity: qty,
      performedBy: this.performer(input.performed_by),
      notes: input.notes?.trim() || null,
    });

    return { target_equipment_id: targetId };
  }

  async listLoans(): Promise<EnrichedEquipmentLoan[]> {
    const [loans, equipments, companies] = await Promise.all([
      this.repo.listLoans({ companyId: this.actor.companyId }),
      this.repo.listEquipments(this.actor.companyId),
      this.repo.listCompanies(),
    ]);

    const eqMap = new Map(equipments.map((e) => [e.id, e]));
    const compMap = new Map(companies.map((c) => [c.id, c]));

    return loans.map((l) => {
      const eq = eqMap.get(l.equipment_id);
      const borrowerCompName = l.borrower_company_id
        ? compMap.get(l.borrower_company_id)?.name ?? "Empresa"
        : null;
      const borrowerDisplayName =
        l.borrower_type === "user"
          ? l.borrower_user_email
            ? `${l.borrower_user_name || "Usuário"} (${l.borrower_user_email})`
            : l.borrower_user_name || "Usuário"
          : borrowerCompName ?? "Empresa";

      return {
        ...l,
        equipment_code: eq?.code ?? "—",
        equipment_name: eq?.name ?? "Equipamento",
        equipment_tracking_type: eq?.tracking_type ?? "unique",
        owner_company_name: compMap.get(l.owner_company_id)?.name ?? "Empresa",
        borrower_company_name: borrowerCompName,
        borrower_display_name: borrowerDisplayName,
        direction:
          l.owner_company_id === this.actor.companyId ? "outgoing" : "incoming",
      };
    });
  }

  async createLoan(input: {
    equipment_id: string;
    borrower_type?: "company" | "user";
    borrower_company_id?: string | null;
    borrower_member_id?: string | null;
    borrower_user_name?: string | null;
    borrower_user_email?: string | null;
    quantity: number;
    expected_return_date?: string | null;
    performed_by?: string;
    notes?: string | null;
  }) {
    this.requirePermission(
      this.perms.canLoanBetweenCompanies,
      "emprestar equipamentos"
    );

    const borrowerType = input.borrower_type ?? "company";

    const eq = await this.repo.getEquipmentById(input.equipment_id);
    if (!eq || eq.company_id !== this.actor.companyId) {
      throw new DomainError(
        "Apenas equipamentos próprios desta empresa podem ser emprestados.",
        404
      );
    }
    if (eq.status !== "available") {
      throw new DomainError(
        "Apenas equipamentos operacionais podem ser emprestados.",
        409
      );
    }

    let borrowerCompanyId: string | null = null;
    let borrowerMemberId: string | null = null;
    let borrowerUserName: string | null = null;
    let borrowerUserEmail: string | null = null;
    let borrowerLabel = "";

    if (borrowerType === "company") {
      if (!input.borrower_company_id) {
        throw new DomainError("Selecione a empresa destinatária.");
      }
      if (input.borrower_company_id === this.actor.companyId) {
        throw new DomainError(
          "Selecione uma empresa destinatária diferente da atual."
        );
      }
      const destCompany = await this.repo.getCompanyById(
        input.borrower_company_id
      );
      if (!destCompany) {
        throw new DomainError("Empresa destinatária não encontrada.", 404);
      }
      borrowerCompanyId = destCompany.id;
      borrowerLabel = destCompany.name;
    } else {
      if (input.borrower_member_id) {
        const member = await this.repo.getMemberById(input.borrower_member_id);
        if (!member || member.company_id !== this.actor.companyId) {
          throw new DomainError("Usuário selecionado não encontrado nesta empresa.", 404);
        }
        borrowerMemberId = member.id;
        borrowerUserName = member.full_name;
        borrowerUserEmail = member.email;
      } else {
        const cleanName = input.borrower_user_name?.trim() || "";
        if (!cleanName) {
          throw new DomainError("Informe o nome do usuário destinatário.");
        }
        borrowerUserName = cleanName;
        borrowerUserEmail = input.borrower_user_email?.trim() || null;
      }
      borrowerLabel = borrowerUserEmail
        ? `Usuário ${borrowerUserName} (${borrowerUserEmail})`
        : `Usuário ${borrowerUserName}`;
    }

    const [activeAllocs, activeLoans] = await Promise.all([
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        equipmentId: eq.id,
        statuses: ["reserved", "allocated"],
      }),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        equipmentId: eq.id,
        status: "active",
      }),
    ]);

    const committed =
      activeAllocs.reduce((sum, a) => sum + a.quantity, 0) +
      activeLoans
        .filter((l) => l.owner_company_id === this.actor.companyId)
        .reduce((sum, l) => sum + l.quantity, 0);
    const available = eq.total_quantity - committed;
    const qty = eq.tracking_type === "unique" ? 1 : input.quantity;

    if (qty < 1 || qty > available) {
      throw new DomainError(
        `Estoque insuficiente para empréstimo. Disponível: ${available}.`,
        409
      );
    }

    const loan = await this.repo.createLoan({
      equipment_id: eq.id,
      owner_company_id: this.actor.companyId,
      borrower_type: borrowerType,
      borrower_company_id: borrowerCompanyId,
      borrower_member_id: borrowerMemberId,
      borrower_user_name: borrowerUserName,
      borrower_user_email: borrowerUserEmail,
      quantity: qty,
      status: "active",
      loaned_by: this.performer(input.performed_by),
      expected_return_date: input.expected_return_date
        ? new Date(input.expected_return_date).toISOString()
        : null,
      returned_at: null,
      returned_by: null,
      notes: input.notes?.trim() || null,
    });

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: eq.id,
      action: "loan_out",
      quantity: qty,
      from_company_id: this.actor.companyId,
      to_company_id: borrowerCompanyId,
      from_event_id: null,
      from_location_id: null,
      to_event_id: null,
      to_location_id: null,
      performed_by: this.performer(input.performed_by),
      notes: input.notes?.trim()
        ? `Emprestado para ${borrowerLabel} — ${input.notes.trim()}`
        : `Emprestado para ${borrowerLabel}`,
    });

    return loan;
  }

  async returnLoan(
    loanId: string,
    input: { performed_by?: string; notes?: string | null }
  ) {
    this.requirePermission(
      this.perms.canLoanBetweenCompanies,
      "registrar devolução de empréstimo"
    );

    const loan = await this.repo.getLoanById(loanId);
    if (!loan || loan.status !== "active") {
      throw new DomainError("Empréstimo ativo não encontrado.", 404);
    }
    if (
      loan.owner_company_id !== this.actor.companyId &&
      loan.borrower_company_id !== this.actor.companyId
    ) {
      throw new DomainError("Sem permissão sobre este empréstimo.", 403);
    }

    // Se a empresa tomadora estiver devolvendo, verifica se ainda está alocado em algum evento dela
    if (
      loan.borrower_type === "company" &&
      loan.borrower_company_id === this.actor.companyId
    ) {
      const borrowerAllocs = await this.repo.listAllocations({
        companyId: this.actor.companyId,
        equipmentId: loan.equipment_id,
        statuses: ["reserved", "allocated"],
      });
      if (borrowerAllocs.length > 0) {
        throw new DomainError(
          "Recolha ou cancele as reservas/alocações deste equipamento em seus eventos antes de devolver o empréstimo.",
          409
        );
      }
    }

    const updated = await this.repo.updateLoan(loan.id, {
      status: "returned",
      returned_at: new Date().toISOString(),
      returned_by: this.performer(input.performed_by),
      notes: input.notes?.trim() || loan.notes,
    });

    const userSuffix =
      loan.borrower_type === "user" && loan.borrower_user_name
        ? ` (Usuário: ${loan.borrower_user_name})`
        : "";

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: loan.equipment_id,
      action: "loan_return",
      quantity: loan.quantity,
      from_company_id: loan.borrower_company_id,
      to_company_id: loan.owner_company_id,
      from_event_id: null,
      from_location_id: null,
      to_event_id: null,
      to_location_id: null,
      performed_by: this.performer(input.performed_by),
      notes:
        input.notes?.trim() ||
        `Devolução de empréstimo concluída${userSuffix}`,
    });

    return updated;
  }

  // ---------------------------------------------------------------------------
  // Events & Event Locations
  // ---------------------------------------------------------------------------
  async listEventSummaries(): Promise<EventSummary[]> {
    const [rawEvents, locations, activeAllocs] = await Promise.all([
      this.repo.listEvents(this.actor.companyId),
      this.repo.listLocations(this.actor.companyId),
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        statuses: ["reserved", "allocated"],
      }),
    ]);

    const events = await this.syncEventStatuses(rawEvents);

    return events.map((event) => {
      const evLocations = locations.filter((l) => l.event_id === event.id);
      const evAllocs = activeAllocs.filter((a) => a.event_id === event.id);
      const reservedUnits = evAllocs
        .filter((a) => a.status === "reserved")
        .reduce((sum, a) => sum + a.quantity, 0);
      const allocated = evAllocs.filter((a) => a.status === "allocated");
      const allocatedUnits = allocated.reduce((sum, a) => sum + a.quantity, 0);
      const uniqueEqIds = new Set(allocated.map((a) => a.equipment_id));
      const pendingReturnUnits = reservedUnits + allocatedUnits;
      return {
        ...event,
        locations_count: evLocations.length,
        reserved_units_count: reservedUnits,
        allocated_items_count: uniqueEqIds.size,
        allocated_units_count: allocatedUnits,
        pending_return_units_count: pendingReturnUnits,
        awaiting_return: isEventAwaitingReturn(event.status, pendingReturnUnits),
      };
    });
  }

  async getEventDetail(id: string): Promise<EventDetail> {
    const [
      allEventAllocs,
      equipments,
      rawEvents,
      allLocations,
      logs,
      companies,
      scheduledMoves,
    ] = await Promise.all([
      this.repo.listAllocations({
        companyId: this.actor.companyId,
        eventId: id,
      }),
      this.repo.listEquipments(this.actor.companyId),
      this.repo.listEvents(this.actor.companyId),
      this.repo.listLocations(this.actor.companyId),
      this.repo.listMovementLogs({
        companyId: this.actor.companyId,
        eventId: id,
      }),
      this.repo.listCompanies(),
      this.repo.listScheduledMoves({
        companyId: this.actor.companyId,
        eventId: id,
      }),
    ]);

    const allEvents = await this.syncEventStatuses(rawEvents);
    const event = allEvents.find((e) => e.id === id);
    if (!event || event.company_id !== this.actor.companyId) {
      throw new DomainError("Evento não encontrado nesta empresa.", 404);
    }

    const locations = allLocations.filter((l) => l.event_id === id);

    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(allEvents.map((e) => [e.id, e]));
    const locationMap = new Map(allLocations.map((l) => [l.id, l]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));

    const enrich = (items: Allocation[]): EnrichedAllocation[] =>
      items
        .map((allocation) => {
          const equipment = equipmentMap.get(allocation.equipment_id);
          const location = locationMap.get(allocation.current_location_id);
          if (!equipment || !location) return null;
          return { ...allocation, equipment, event, location };
        })
        .filter((item): item is EnrichedAllocation => item !== null);

    const enrichedScheduledMoves: EnrichedScheduledMove[] = scheduledMoves.map(
      (sm) => {
        const eq = equipmentMap.get(sm.equipment_id);
        return {
          ...sm,
          equipment_code: eq?.code ?? "—",
          equipment_name: eq?.name ?? "Equipamento",
          equipment_tracking_type: eq?.tracking_type ?? "unique",
          from_location_name: locationMap.get(sm.from_location_id)?.name ?? "Local",
          to_location_name: locationMap.get(sm.to_location_id)?.name ?? "Local",
        };
      }
    );

    const activeEventAllocs = enrich(
      allEventAllocs.filter(
        (a) => a.status === "reserved" || a.status === "allocated"
      )
    );
    const pendingReturnUnits = activeEventAllocs.reduce(
      (sum, a) => sum + a.quantity,
      0
    );

    return {
      ...event,
      locations,
      allocations: activeEventAllocs,
      returned_allocations: enrich(
        allEventAllocs.filter((a) => a.status === "returned")
      ),
      scheduled_moves: enrichedScheduledMoves,
      movements: this.enrichLogs(
        logs,
        equipmentMap,
        eventMap,
        locationMap,
        companyMap
      ),
      pending_return_units_count: pendingReturnUnits,
      awaiting_return: isEventAwaitingReturn(event.status, pendingReturnUnits),
    };
  }

  async createEvent(input: {
    name: string;
    client_name?: string | null;
    venue_name: string;
    start_date: string;
    end_date: string;
    status: EventStatus;
    notes?: string | null;
    initial_locations?: Array<{
      name: string;
      description?: string | null;
      responsible_person?: string | null;
      operating_start_time?: string | null;
      operating_end_time?: string | null;
      operating_hours_notes?: string | null;
    }>;
  }): Promise<EventDetail> {
    this.requirePermission(this.perms.canManageEvents, "cadastrar eventos");

    if (
      new Date(input.end_date).getTime() < new Date(input.start_date).getTime()
    ) {
      throw new DomainError(
        "A data de término não pode ser anterior à data de início."
      );
    }

    const startIso = new Date(input.start_date).toISOString();
    const endIso = new Date(input.end_date).toISOString();
    const effectiveStatus = resolveEffectiveEventStatus({
      status: input.status,
      start_date: startIso,
      end_date: endIso,
    });

    const event = await this.repo.createEvent({
      company_id: this.actor.companyId,
      name: input.name.trim(),
      client_name: input.client_name?.trim() || null,
      venue_name: input.venue_name.trim(),
      start_date: startIso,
      end_date: endIso,
      status: effectiveStatus,
      notes: input.notes?.trim() || null,
    });

    const locationsToCreate =
      input.initial_locations && input.initial_locations.length > 0
        ? input.initial_locations
        : [
            {
              name: "Base / Check-in do Evento",
              description: "Ponto inicial de recebimento e conferência",
              responsible_person: null,
              operating_start_time: null,
              operating_end_time: null,
              operating_hours_notes: null,
            },
          ];

    const seen = new Set<string>();
    for (const loc of locationsToCreate) {
      const norm = loc.name.trim().toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      await this.repo.createLocation({
        company_id: this.actor.companyId,
        event_id: event.id,
        name: loc.name.trim(),
        description: loc.description?.trim() || null,
        responsible_person: loc.responsible_person?.trim() || null,
        operating_start_time: loc.operating_start_time?.trim() || null,
        operating_end_time: loc.operating_end_time?.trim() || null,
        operating_hours_notes: loc.operating_hours_notes?.trim() || null,
      });
    }

    return this.getEventDetail(event.id);
  }

  async updateEvent(
    id: string,
    patch: {
      name?: string;
      client_name?: string | null;
      venue_name?: string;
      start_date?: string;
      end_date?: string;
      status?: EventStatus;
      notes?: string | null;
    }
  ): Promise<EventRecord> {
    this.requirePermission(this.perms.canManageEvents, "editar eventos");

    const current = await this.repo.getEventById(id);
    if (!current || current.company_id !== this.actor.companyId) {
      throw new DomainError("Evento não encontrado nesta empresa.", 404);
    }

    const startDate = patch.start_date
      ? new Date(patch.start_date).toISOString()
      : current.start_date;
    const endDate = patch.end_date
      ? new Date(patch.end_date).toISOString()
      : current.end_date;

    if (new Date(endDate).getTime() < new Date(startDate).getTime()) {
      throw new DomainError(
        "A data de término não pode ser anterior à data de início."
      );
    }

    if (
      patch.status &&
      patch.status === "cancelled" &&
      patch.status !== current.status
    ) {
      const activeAllocs = await this.repo.listAllocations({
        companyId: this.actor.companyId,
        eventId: id,
        statuses: ["reserved", "allocated"],
      });
      if (activeAllocs.length > 0) {
        const totalUnits = activeAllocs.reduce((sum, a) => sum + a.quantity, 0);
        throw new DomainError(
          `Este evento ainda possui ${totalUnits} unidade(s) reservada(s) ou alocada(s). Confira e recolha os equipamentos antes de cancelar.`,
          409
        );
      }
    }

    const nextStatus = resolveEffectiveEventStatus({
      status: patch.status ?? current.status,
      start_date: startDate,
      end_date: endDate,
    });

    return this.repo.updateEvent(id, {
      name: patch.name?.trim() ?? current.name,
      client_name:
        patch.client_name !== undefined
          ? patch.client_name?.trim() || null
          : current.client_name,
      venue_name: patch.venue_name?.trim() ?? current.venue_name,
      start_date: startDate,
      end_date: endDate,
      status: nextStatus,
      notes:
        patch.notes !== undefined
          ? patch.notes?.trim() || null
          : current.notes,
    });
  }

  async deleteEvent(id: string): Promise<void> {
    this.requirePermission(this.perms.canDelete, "excluir eventos");
    const current = await this.repo.getEventById(id);
    if (!current || current.company_id !== this.actor.companyId) {
      throw new DomainError("Evento não encontrado nesta empresa.", 404);
    }
    const activeAllocs = await this.repo.listAllocations({
      companyId: this.actor.companyId,
      eventId: id,
      statuses: ["reserved", "allocated"],
    });
    if (activeAllocs.length > 0) {
      throw new DomainError(
        "Não é possível excluir um evento com equipamentos reservados ou alocados.",
        409
      );
    }
    await this.repo.deleteEvent(id);
  }

  async createEventLocation(
    eventId: string,
    input: {
      name: string;
      description?: string | null;
      responsible_person?: string | null;
      operating_start_time?: string | null;
      operating_end_time?: string | null;
      operating_hours_notes?: string | null;
    }
  ): Promise<EventLocation> {
    this.requirePermission(
      this.perms.canManageEvents,
      "cadastrar locais do evento"
    );
    const event = await this.repo.getEventById(eventId);
    if (!event || event.company_id !== this.actor.companyId) {
      throw new DomainError("Evento não encontrado nesta empresa.", 404);
    }

    const existing = await this.repo.listLocations(this.actor.companyId, eventId);
    if (
      existing.some(
        (l) => l.name.trim().toLowerCase() === input.name.trim().toLowerCase()
      )
    ) {
      throw new DomainError(
        `Já existe um local chamado "${input.name.trim()}" neste evento.`,
        409
      );
    }

    return this.repo.createLocation({
      company_id: this.actor.companyId,
      event_id: eventId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      responsible_person: input.responsible_person?.trim() || null,
      operating_start_time: input.operating_start_time?.trim() || null,
      operating_end_time: input.operating_end_time?.trim() || null,
      operating_hours_notes: input.operating_hours_notes?.trim() || null,
    });
  }

  async updateEventLocation(
    eventId: string,
    locationId: string,
    patch: {
      name?: string;
      description?: string | null;
      responsible_person?: string | null;
      operating_start_time?: string | null;
      operating_end_time?: string | null;
      operating_hours_notes?: string | null;
    }
  ): Promise<EventLocation> {
    this.requirePermission(this.perms.canManageEvents, "editar locais do evento");
    const loc = await this.repo.getLocationById(locationId);
    if (
      !loc ||
      loc.event_id !== eventId ||
      loc.company_id !== this.actor.companyId
    ) {
      throw new DomainError("Local não encontrado neste evento.", 404);
    }

    return this.repo.updateLocation(locationId, {
      name: patch.name?.trim() ?? loc.name,
      description:
        patch.description !== undefined
          ? patch.description?.trim() || null
          : loc.description,
      responsible_person:
        patch.responsible_person !== undefined
          ? patch.responsible_person?.trim() || null
          : loc.responsible_person,
      operating_start_time:
        patch.operating_start_time !== undefined
          ? patch.operating_start_time?.trim() || null
          : loc.operating_start_time,
      operating_end_time:
        patch.operating_end_time !== undefined
          ? patch.operating_end_time?.trim() || null
          : loc.operating_end_time,
      operating_hours_notes:
        patch.operating_hours_notes !== undefined
          ? patch.operating_hours_notes?.trim() || null
          : loc.operating_hours_notes,
    });
  }

  async deleteEventLocation(eventId: string, locationId: string): Promise<void> {
    this.requirePermission(this.perms.canDelete, "excluir locais do evento");
    const loc = await this.repo.getLocationById(locationId);
    if (
      !loc ||
      loc.event_id !== eventId ||
      loc.company_id !== this.actor.companyId
    ) {
      throw new DomainError("Local não encontrado neste evento.", 404);
    }

    const activeAllocs = await this.repo.listAllocations({
      companyId: this.actor.companyId,
      eventId,
      statuses: ["reserved", "allocated"],
    });
    if (activeAllocs.some((a) => a.current_location_id === locationId)) {
      throw new DomainError(
        "Não é possível excluir um local que possui equipamentos reservados ou alocados.",
        409
      );
    }

    await this.repo.deleteLocation(locationId);
  }

  // ---------------------------------------------------------------------------
  // Reserve, Allocate, Confirm, Move, Transfer, Post-Event Check-in
  // ---------------------------------------------------------------------------
  async allocateEquipment(input: {
    equipment_id: string;
    event_id: string;
    location_id: string;
    quantity: number;
    mode?: "reserve" | "allocate";
    performed_by?: string;
    notes?: string | null;
  }): Promise<Allocation> {
    const mode = input.mode ?? "allocate";
    this.requirePermission(
      mode === "reserve" ? this.perms.canReserve : this.perms.canAllocate,
      mode === "reserve" ? "reservar equipamentos" : "alocar equipamentos"
    );

    const [equipment, event, location, activeLoans] = await Promise.all([
      this.repo.getEquipmentById(input.equipment_id),
      this.repo.getEventById(input.event_id),
      this.repo.getLocationById(input.location_id),
      this.repo.listLoans({
        companyId: this.actor.companyId,
        equipmentId: input.equipment_id,
        status: "active",
      }),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);

    const isOwn = equipment.company_id === this.actor.companyId;
    const borrowedQty = activeLoans
      .filter((l) => l.borrower_company_id === this.actor.companyId)
      .reduce((sum, l) => sum + l.quantity, 0);
    const loanedOutQty = activeLoans
      .filter((l) => l.owner_company_id === this.actor.companyId)
      .reduce((sum, l) => sum + l.quantity, 0);

    if (!isOwn && borrowedQty === 0) {
      throw new DomainError(
        "Este equipamento não pertence nem está emprestado à sua empresa.",
        403
      );
    }

    if (!event || event.company_id !== this.actor.companyId) {
      throw new DomainError("Evento não encontrado nesta empresa.", 404);
    }
    if (!location || location.event_id !== event.id) {
      throw new DomainError("Local não pertence ao evento selecionado.", 400);
    }
    if (equipment.status !== "available") {
      throw new DomainError(
        `Equipamento "${equipment.code}" está "${equipment.status}" e não pode ser utilizado.`,
        409
      );
    }
    const effectiveEventStatus = resolveEffectiveEventStatus(event);
    if (effectiveEventStatus !== event.status && this.perms.canManageEvents) {
      await this.repo.updateEvent(event.id, { status: effectiveEventStatus });
    }
    if (effectiveEventStatus === "completed" || effectiveEventStatus === "cancelled") {
      throw new DomainError(
        "Não é possível reservar ou alocar em eventos concluídos ou cancelados.",
        409
      );
    }

    const qty = equipment.tracking_type === "unique" ? 1 : input.quantity;
    const activeAllocs = await this.repo.listAllocations({
      companyId: this.actor.companyId,
      equipmentId: equipment.id,
      statuses: ["reserved", "allocated"],
    });
    const alreadyCommitted = activeAllocs.reduce((sum, a) => sum + a.quantity, 0);
    const totalCapacity = isOwn
      ? equipment.total_quantity - loanedOutQty
      : borrowedQty;
    const availableQty = totalCapacity - alreadyCommitted;

    if (qty > availableQty) {
      throw new DomainError(
        `Estoque insuficiente para "${equipment.code}". Disponível: ${Math.max(0, availableQty)}, solicitado: ${qty}.`,
        409
      );
    }

    const targetStatus = mode === "reserve" ? "reserved" : "allocated";
    const existingSameSpot = activeAllocs.find(
      (a) =>
        a.event_id === event.id &&
        a.current_location_id === location.id &&
        a.status === targetStatus
    );

    const who = this.performer(input.performed_by);
    let result: Allocation;

    if (existingSameSpot) {
      result = await this.repo.updateAllocation(existingSameSpot.id, {
        quantity: existingSameSpot.quantity + qty,
        assigned_by: who,
        notes: input.notes?.trim() || existingSameSpot.notes,
      });
    } else {
      result = await this.repo.createAllocation({
        company_id: this.actor.companyId,
        equipment_id: equipment.id,
        event_id: event.id,
        current_location_id: location.id,
        quantity: qty,
        status: targetStatus,
        assigned_by: who,
        notes: input.notes?.trim() || null,
        returned_at: null,
        return_condition: null,
        return_notes: null,
        checked_by: null,
        checked_at: null,
      });
    }

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: equipment.id,
      action: mode === "reserve" ? "reserve" : "allocate",
      quantity: qty,
      from_company_id: null,
      to_company_id: null,
      from_event_id: null,
      from_location_id: null,
      to_event_id: event.id,
      to_location_id: location.id,
      performed_by: who,
      notes: input.notes?.trim() || null,
    });

    return result;
  }

  async confirmReservation(
    allocationId: string,
    input: { to_location_id?: string; performed_by?: string; notes?: string | null }
  ): Promise<Allocation> {
    this.requirePermission(
      this.perms.canAllocate,
      "efetivar reservas em alocações"
    );

    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "reserved"
    ) {
      throw new DomainError("Reserva ativa não encontrada.", 404);
    }

    const destLocationId = input.to_location_id || allocation.current_location_id;
    const destLoc = await this.repo.getLocationById(destLocationId);
    if (!destLoc || destLoc.event_id !== allocation.event_id) {
      throw new DomainError("Local de destino inválido para este evento.", 400);
    }

    const who = this.performer(input.performed_by);
    const updated = await this.repo.updateAllocation(allocation.id, {
      status: "allocated",
      current_location_id: destLocationId,
      assigned_by: who,
      notes: input.notes?.trim() || allocation.notes,
    });

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: allocation.equipment_id,
      action: "allocate",
      quantity: allocation.quantity,
      from_company_id: null,
      to_company_id: null,
      from_event_id: allocation.event_id,
      from_location_id: allocation.current_location_id,
      to_event_id: allocation.event_id,
      to_location_id: destLocationId,
      performed_by: who,
      notes: input.notes?.trim() || "Reserva confirmada e alocada em campo",
    });

    return updated;
  }

  async cancelReservation(allocationId: string): Promise<void> {
    this.requirePermission(this.perms.canDelete, "excluir/cancelar reservas");
    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "reserved"
    ) {
      throw new DomainError("Reserva não encontrada.", 404);
    }
    await this.repo.deleteAllocation(allocation.id);
  }

  async moveAllocationLocation(
    allocationId: string,
    input: {
      to_location_id: string;
      quantity?: number;
      performed_by?: string;
      notes?: string | null;
    }
  ): Promise<Allocation> {
    this.requirePermission(
      this.perms.canAllocate,
      "movimentar equipamentos entre locais"
    );

    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "allocated"
    ) {
      throw new DomainError("Alocação ativa não encontrada.", 404);
    }

    const [equipment, destLocation] = await Promise.all([
      this.repo.getEquipmentById(allocation.equipment_id),
      this.repo.getLocationById(input.to_location_id),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);
    if (!destLocation || destLocation.event_id !== allocation.event_id) {
      throw new DomainError("Local de destino deve pertencer ao mesmo evento.");
    }
    if (destLocation.id === allocation.current_location_id) {
      throw new DomainError("O equipamento já se encontra neste local.");
    }

    const moveQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);
    if (moveQty < 1 || moveQty > allocation.quantity) {
      throw new DomainError(
        `Quantidade inválida. Disponível neste local: ${allocation.quantity}.`
      );
    }

    const eventAllocs = await this.repo.listAllocations({
      companyId: this.actor.companyId,
      eventId: allocation.event_id,
      equipmentId: allocation.equipment_id,
      statuses: ["allocated"],
    });
    const existingDest = eventAllocs.find(
      (a) => a.current_location_id === destLocation.id
    );

    const fromLocationId = allocation.current_location_id;
    const who = this.performer(input.performed_by);
    let targetAllocation: Allocation;

    if (moveQty === allocation.quantity) {
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + moveQty,
          assigned_by: who,
          notes: input.notes?.trim() || existingDest.notes,
        });
        await this.repo.deleteAllocation(allocation.id);
      } else {
        targetAllocation = await this.repo.updateAllocation(allocation.id, {
          current_location_id: destLocation.id,
          assigned_by: who,
          notes: input.notes?.trim() || allocation.notes,
        });
      }
    } else {
      await this.repo.updateAllocation(allocation.id, {
        quantity: allocation.quantity - moveQty,
      });
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + moveQty,
          assigned_by: who,
          notes: input.notes?.trim() || existingDest.notes,
        });
      } else {
        targetAllocation = await this.repo.createAllocation({
          company_id: this.actor.companyId,
          equipment_id: allocation.equipment_id,
          event_id: allocation.event_id,
          current_location_id: destLocation.id,
          quantity: moveQty,
          status: "allocated",
          assigned_by: who,
          notes: input.notes?.trim() || null,
          returned_at: null,
          return_condition: null,
          return_notes: null,
          checked_by: null,
          checked_at: null,
        });
      }
    }

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: allocation.equipment_id,
      action: "move_location",
      quantity: moveQty,
      from_company_id: null,
      to_company_id: null,
      from_event_id: allocation.event_id,
      from_location_id: fromLocationId,
      to_event_id: allocation.event_id,
      to_location_id: destLocation.id,
      performed_by: who,
      notes: input.notes?.trim() || null,
    });

    return targetAllocation;
  }

  async transferAllocationToEvent(
    allocationId: string,
    input: {
      to_event_id: string;
      to_location_id: string;
      quantity?: number;
      performed_by?: string;
      notes?: string | null;
    }
  ): Promise<Allocation> {
    this.requirePermission(
      this.perms.canAllocate,
      "transferir equipamentos entre eventos"
    );

    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "allocated"
    ) {
      throw new DomainError("Alocação ativa não encontrada.", 404);
    }

    if (input.to_event_id === allocation.event_id) {
      throw new DomainError("Use a troca de local para o mesmo evento.");
    }

    const [equipment, destEvent, destLocation] = await Promise.all([
      this.repo.getEquipmentById(allocation.equipment_id),
      this.repo.getEventById(input.to_event_id),
      this.repo.getLocationById(input.to_location_id),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);
    if (!destEvent || destEvent.company_id !== this.actor.companyId) {
      throw new DomainError("Evento de destino não encontrado.", 404);
    }
    const effectiveDestStatus = resolveEffectiveEventStatus(destEvent);
    if (effectiveDestStatus !== destEvent.status && this.perms.canManageEvents) {
      await this.repo.updateEvent(destEvent.id, { status: effectiveDestStatus });
    }
    if (effectiveDestStatus === "completed" || effectiveDestStatus === "cancelled") {
      throw new DomainError(
        "Não é possível transferir para eventos concluídos ou cancelados.",
        409
      );
    }
    if (!destLocation || destLocation.event_id !== destEvent.id) {
      throw new DomainError("Local não pertence ao evento de destino.");
    }

    const transferQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);
    if (transferQty < 1 || transferQty > allocation.quantity) {
      throw new DomainError("Quantidade inválida para transferência.");
    }

    const destEventAllocs = await this.repo.listAllocations({
      companyId: this.actor.companyId,
      eventId: destEvent.id,
      equipmentId: allocation.equipment_id,
      statuses: ["allocated"],
    });
    const existingDest = destEventAllocs.find(
      (a) => a.current_location_id === destLocation.id
    );

    const fromEventId = allocation.event_id;
    const fromLocationId = allocation.current_location_id;
    const who = this.performer(input.performed_by);
    let targetAllocation: Allocation;

    if (transferQty === allocation.quantity) {
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + transferQty,
          assigned_by: who,
          notes: input.notes?.trim() || existingDest.notes,
        });
        await this.repo.deleteAllocation(allocation.id);
      } else {
        targetAllocation = await this.repo.updateAllocation(allocation.id, {
          event_id: destEvent.id,
          current_location_id: destLocation.id,
          assigned_by: who,
          notes: input.notes?.trim() || allocation.notes,
        });
      }
    } else {
      await this.repo.updateAllocation(allocation.id, {
        quantity: allocation.quantity - transferQty,
      });
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + transferQty,
          assigned_by: who,
          notes: input.notes?.trim() || existingDest.notes,
        });
      } else {
        targetAllocation = await this.repo.createAllocation({
          company_id: this.actor.companyId,
          equipment_id: allocation.equipment_id,
          event_id: destEvent.id,
          current_location_id: destLocation.id,
          quantity: transferQty,
          status: "allocated",
          assigned_by: who,
          notes: input.notes?.trim() || null,
          returned_at: null,
          return_condition: null,
          return_notes: null,
          checked_by: null,
          checked_at: null,
        });
      }
    }

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: allocation.equipment_id,
      action: "transfer_event",
      quantity: transferQty,
      from_company_id: null,
      to_company_id: null,
      from_event_id: fromEventId,
      from_location_id: fromLocationId,
      to_event_id: destEvent.id,
      to_location_id: destLocation.id,
      performed_by: who,
      notes: input.notes?.trim() || null,
    });

    return targetAllocation;
  }

  /**
   * Conferência e recolhimento pós-evento (permitido para Admin, Supervisor e Operador).
   */
  async returnAllocation(
    allocationId: string,
    input: {
      quantity?: number;
      return_condition?: ReturnCondition;
      performed_by?: string;
      notes?: string | null;
    }
  ): Promise<{ returned_quantity: number; remaining_quantity: number }> {
    this.requirePermission(
      this.perms.canCheckInPostEvent,
      "conferir e recolher equipamentos"
    );

    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "allocated"
    ) {
      throw new DomainError(
        "Alocação em campo não encontrada para recolhimento.",
        404
      );
    }

    const equipment = await this.repo.getEquipmentById(allocation.equipment_id);
    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);

    const returnQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);
    if (returnQty < 1 || returnQty > allocation.quantity) {
      throw new DomainError(
        `Quantidade inválida para recolhimento. Alocado neste local: ${allocation.quantity}.`
      );
    }

    const condition = input.return_condition ?? "ok";
    const who = this.performer(input.performed_by);
    const now = new Date().toISOString();
    const remainingQty = allocation.quantity - returnQty;

    if (remainingQty === 0) {
      await this.repo.updateAllocation(allocation.id, {
        status: "returned",
        returned_at: now,
        return_condition: condition,
        return_notes: input.notes?.trim() || null,
        checked_by: who,
        checked_at: now,
      });
    } else {
      await this.repo.updateAllocation(allocation.id, {
        quantity: remainingQty,
        return_condition: condition,
        return_notes: input.notes?.trim() || null,
        checked_by: who,
        checked_at: now,
      });
    }

    const condLabel =
      condition === "ok"
        ? "Conferência OK"
        : condition === "damaged"
          ? "AVARIADO — requer manutenção"
          : "FALTANDO ACESSÓRIOS";

    await this.repo.createMovementLog({
      company_id: this.actor.companyId,
      equipment_id: allocation.equipment_id,
      action: "return",
      quantity: returnQty,
      from_company_id: null,
      to_company_id: null,
      from_event_id: allocation.event_id,
      from_location_id: allocation.current_location_id,
      to_event_id: null,
      to_location_id: null,
      performed_by: who,
      notes: input.notes?.trim()
        ? `[${condLabel}] ${input.notes.trim()}`
        : `[${condLabel}]`,
    });

    return {
      returned_quantity: returnQty,
      remaining_quantity: remainingQty,
    };
  }

  // ---------------------------------------------------------------------------
  // Scheduled Moves inside Events (Admin & Supervisor)
  // ---------------------------------------------------------------------------
  async createScheduledMove(
    allocationId: string,
    input: {
      to_location_id: string;
      scheduled_for: string;
      quantity?: number;
      performed_by?: string;
      notes?: string | null;
    }
  ): Promise<ScheduledMove> {
    this.requirePermission(
      this.perms.canAllocate,
      "agendar movimentações de equipamentos"
    );

    const allocation = await this.repo.getAllocationById(allocationId);
    if (
      !allocation ||
      allocation.company_id !== this.actor.companyId ||
      allocation.status !== "allocated"
    ) {
      throw new DomainError(
        "Alocação ativa não encontrada para agendar movimentação.",
        404
      );
    }

    const [equipment, destLocation, existingPending] = await Promise.all([
      this.repo.getEquipmentById(allocation.equipment_id),
      this.repo.getLocationById(input.to_location_id),
      this.repo.listScheduledMoves({
        companyId: this.actor.companyId,
        allocationId: allocation.id,
        status: "pending",
      }),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);
    if (!destLocation || destLocation.event_id !== allocation.event_id) {
      throw new DomainError(
        "O local de destino deve pertencer ao mesmo evento.",
        400
      );
    }
    if (destLocation.id === allocation.current_location_id) {
      throw new DomainError(
        "Escolha um local de destino diferente do local atual do equipamento.",
        400
      );
    }

    const scheduledDate = new Date(input.scheduled_for);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new DomainError("Data/hora de agendamento inválida.", 400);
    }

    const moveQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);

    const alreadyScheduledQty = existingPending.reduce(
      (sum, m) => sum + m.quantity,
      0
    );
    const maxSchedulable = allocation.quantity - alreadyScheduledQty;

    if (moveQty < 1 || moveQty > maxSchedulable) {
      throw new DomainError(
        maxSchedulable <= 0
          ? "Todas as unidades deste local já possuem movimentação agendada pendente."
          : `Quantidade inválida para agendamento. Disponível para agendar: ${maxSchedulable}.`,
        409
      );
    }

    return this.repo.createScheduledMove({
      company_id: this.actor.companyId,
      event_id: allocation.event_id,
      allocation_id: allocation.id,
      equipment_id: allocation.equipment_id,
      from_location_id: allocation.current_location_id,
      to_location_id: destLocation.id,
      quantity: moveQty,
      scheduled_for: scheduledDate.toISOString(),
      status: "pending",
      scheduled_by: this.performer(input.performed_by),
      executed_at: null,
      executed_by: null,
      notes: input.notes?.trim() || null,
    });
  }

  async executeScheduledMove(
    scheduledMoveId: string,
    input: { performed_by?: string; notes?: string | null }
  ): Promise<ScheduledMove> {
    this.requirePermission(
      this.perms.canAllocate,
      "executar movimentações agendadas"
    );

    const move = await this.repo.getScheduledMoveById(scheduledMoveId);
    if (
      !move ||
      move.company_id !== this.actor.companyId ||
      move.status !== "pending"
    ) {
      throw new DomainError("Movimentação agendada pendente não encontrada.", 404);
    }

    if (!move.allocation_id) {
      throw new DomainError(
        "A alocação original deste agendamento não existe mais.",
        409
      );
    }

    const who = this.performer(input.performed_by);
    const noteText =
      input.notes?.trim() ||
      (move.notes
        ? `[Agendada] ${move.notes}`
        : "Movimentação agendada executada");

    await this.moveAllocationLocation(move.allocation_id, {
      to_location_id: move.to_location_id,
      quantity: move.quantity,
      performed_by: who,
      notes: noteText,
    });

    return this.repo.updateScheduledMove(move.id, {
      status: "executed",
      executed_at: new Date().toISOString(),
      executed_by: who,
      notes: input.notes?.trim() || move.notes,
    });
  }

  async cancelScheduledMove(scheduledMoveId: string): Promise<ScheduledMove> {
    this.requirePermission(
      this.perms.canAllocate,
      "cancelar movimentações agendadas"
    );

    const move = await this.repo.getScheduledMoveById(scheduledMoveId);
    if (
      !move ||
      move.company_id !== this.actor.companyId ||
      move.status !== "pending"
    ) {
      throw new DomainError("Movimentação agendada pendente não encontrada.", 404);
    }

    return this.repo.updateScheduledMove(move.id, {
      status: "cancelled",
    });
  }

  // ---------------------------------------------------------------------------
  // Movement Logs
  // ---------------------------------------------------------------------------
  async listMovementLogs(filters?: {
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<EnrichedMovementLog[]> {
    const [logs, equipments, events, locations, companies] = await Promise.all([
      this.repo.listMovementLogs({
        companyId: this.actor.companyId,
        equipmentId: filters?.equipmentId,
        eventId: filters?.eventId,
        limit: filters?.limit,
      }),
      this.repo.listEquipments(this.actor.companyId),
      this.repo.listEvents(this.actor.companyId),
      this.repo.listLocations(this.actor.companyId),
      this.repo.listCompanies(),
    ]);

    return this.enrichLogs(
      logs,
      new Map(equipments.map((e) => [e.id, e])),
      new Map(events.map((e) => [e.id, e])),
      new Map(locations.map((l) => [l.id, l])),
      new Map(companies.map((c) => [c.id, c]))
    );
  }

  private enrichLogs(
    logs: Awaited<ReturnType<AlocaRepository["listMovementLogs"]>>,
    equipmentMap: Map<string, Equipment>,
    eventMap: Map<string, EventRecord>,
    locationMap: Map<string, EventLocation>,
    companyMap: Map<string, Company>
  ): EnrichedMovementLog[] {
    return logs.map((log) => {
      const eq = equipmentMap.get(log.equipment_id);
      return {
        ...log,
        equipment_code: eq?.code ?? "—",
        equipment_name: eq?.name ?? "Equipamento",
        equipment_tracking_type: eq?.tracking_type ?? "unique",
        from_company_name: log.from_company_id
          ? companyMap.get(log.from_company_id)?.name ?? null
          : null,
        to_company_name: log.to_company_id
          ? companyMap.get(log.to_company_id)?.name ?? null
          : null,
        from_event_name: log.from_event_id
          ? eventMap.get(log.from_event_id)?.name ?? null
          : null,
        from_location_name: log.from_location_id
          ? locationMap.get(log.from_location_id)?.name ?? null
          : null,
        to_event_name: log.to_event_id
          ? eventMap.get(log.to_event_id)?.name ?? null
          : null,
        to_location_name: log.to_location_id
          ? locationMap.get(log.to_location_id)?.name ?? null
          : null,
      };
    });
  }
}
