import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import type {
  Allocation,
  AllocationStatus,
  Company,
  CompanyMember,
  Equipment,
  EquipmentLoan,
  EventLocation,
  EventRecord,
  LoanStatus,
  MovementLog,
  ScheduledMove,
  ScheduledMoveStatus,
  StockLocation,
} from "@/types/domain";
import type { AlocaRepository } from "./types";

interface LocalStoreData {
  companies: Company[];
  company_members: CompanyMember[];
  stock_locations: StockLocation[];
  equipments: Equipment[];
  events: EventRecord[];
  event_locations: EventLocation[];
  allocations: Allocation[];
  equipment_loans: EquipmentLoan[];
  scheduled_moves: ScheduledMove[];
  movement_logs: MovementLog[];
}

function createEmptyStore(): LocalStoreData {
  return {
    companies: [],
    company_members: [],
    stock_locations: [],
    equipments: [],
    events: [],
    event_locations: [],
    allocations: [],
    equipment_loans: [],
    scheduled_moves: [],
    movement_logs: [],
  };
}

function createSeedStore(): LocalStoreData {
  const now = new Date().toISOString();
  const c1Id = "local-company-1";
  const stock1Id = randomUUID();
  return {
    companies: [
      {
        id: c1Id,
        name: "Aloca Demo Produções",
        document: "00.000.000/0001-00",
        created_at: now,
        updated_at: now,
      },
    ],
    company_members: [
      {
        id: "local-member-1",
        company_id: c1Id,
        user_id: "local-admin",
        email: "admin@aloca.local",
        full_name: "Administrador Local",
        role: "admin",
        status: "active",
        created_at: now,
        updated_at: now,
      },
    ],
    stock_locations: [
      {
        id: stock1Id,
        company_id: c1Id,
        name: "Depósito Central",
        address: "Galpão Principal",
        description: "Estoque padrão da empresa",
        created_at: now,
        updated_at: now,
      },
    ],
    equipments: [],
    events: [],
    event_locations: [],
    allocations: [],
    equipment_loans: [],
    scheduled_moves: [],
    movement_logs: [],
  };
}

export class LocalFileRepository implements AlocaRepository {
  public readonly mode = "local" as const;
  private readonly filePath: string | null;
  private memoryStore: LocalStoreData | null = null;

  constructor(options?: { filePath?: string | null; seed?: boolean }) {
    this.filePath =
      options?.filePath === undefined
        ? path.join(process.cwd(), ".data", "aloca-v2.json")
        : options.filePath;

    if (this.filePath === null) {
      this.memoryStore = options?.seed ? createSeedStore() : createEmptyStore();
    }
  }

  private readStore(): LocalStoreData {
    if (this.filePath === null) return this.memoryStore!;
    if (!fs.existsSync(this.filePath)) {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const initial = createSeedStore();
      fs.writeFileSync(this.filePath, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    return JSON.parse(fs.readFileSync(this.filePath, "utf-8")) as LocalStoreData;
  }

  private writeStore(data: LocalStoreData): void {
    if (this.filePath === null) {
      this.memoryStore = data;
      return;
    }
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), "utf-8");
  }

  // Companies
  async listCompanies(): Promise<Company[]> {
    return [...this.readStore().companies].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }

  async getCompanyById(id: string): Promise<Company | null> {
    return this.readStore().companies.find((c) => c.id === id) ?? null;
  }

  async createCompanyWithAdmin(data: {
    name: string;
    document?: string | null;
    adminUserId: string;
    adminEmail: string;
    adminFullName: string;
  }): Promise<Company> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const company: Company = {
      id: randomUUID(),
      name: data.name.trim(),
      document: data.document?.trim() || null,
      created_at: now,
      updated_at: now,
    };
    store.companies.push(company);
    store.company_members.push({
      id: randomUUID(),
      company_id: company.id,
      user_id: data.adminUserId,
      email: data.adminEmail.toLowerCase(),
      full_name: data.adminFullName,
      role: "admin",
      status: "active",
      created_at: now,
      updated_at: now,
    });
    store.stock_locations.push({
      id: randomUUID(),
      company_id: company.id,
      name: "Depósito Central",
      address: null,
      description: "Local de estoque padrão da empresa",
      created_at: now,
      updated_at: now,
    });
    this.writeStore(store);
    return company;
  }

  async updateCompany(
    id: string,
    patch: Partial<Omit<Company, "id" | "created_at" | "updated_at">>
  ): Promise<Company> {
    const store = this.readStore();
    const idx = store.companies.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error("Empresa não encontrada.");
    store.companies[idx] = {
      ...store.companies[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.companies[idx];
  }

  async deleteCompany(id: string): Promise<void> {
    const store = this.readStore();
    store.companies = store.companies.filter((c) => c.id !== id);
    store.company_members = store.company_members.filter((m) => m.company_id !== id);
    store.stock_locations = store.stock_locations.filter((s) => s.company_id !== id);
    store.equipments = store.equipments.filter((e) => e.company_id !== id);
    store.events = store.events.filter((e) => e.company_id !== id);
    store.event_locations = store.event_locations.filter((l) => l.company_id !== id);
    store.allocations = store.allocations.filter((a) => a.company_id !== id);
    store.equipment_loans = store.equipment_loans.filter(
      (l) => l.owner_company_id !== id && l.borrower_company_id !== id
    );
    store.movement_logs = store.movement_logs.filter((m) => m.company_id !== id);
    this.writeStore(store);
  }

  // Company Members
  async listMembers(companyId: string): Promise<CompanyMember[]> {
    return this.readStore()
      .company_members.filter((m) => m.company_id === companyId)
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }

  async getMemberById(id: string): Promise<CompanyMember | null> {
    return this.readStore().company_members.find((m) => m.id === id) ?? null;
  }

  async createMember(
    data: Omit<CompanyMember, "id" | "created_at" | "updated_at">
  ): Promise<CompanyMember> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const member: CompanyMember = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.company_members.push(member);
    this.writeStore(store);
    return member;
  }

  async updateMember(
    id: string,
    patch: Partial<
      Omit<CompanyMember, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<CompanyMember> {
    const store = this.readStore();
    const idx = store.company_members.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error("Usuário não encontrado.");
    store.company_members[idx] = {
      ...store.company_members[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.company_members[idx];
  }

  async deleteMember(id: string): Promise<void> {
    const store = this.readStore();
    store.company_members = store.company_members.filter((m) => m.id !== id);
    this.writeStore(store);
  }

  // Stock Locations
  async listStockLocations(companyId: string): Promise<StockLocation[]> {
    return this.readStore()
      .stock_locations.filter((s) => s.company_id === companyId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getStockLocationById(id: string): Promise<StockLocation | null> {
    return this.readStore().stock_locations.find((s) => s.id === id) ?? null;
  }

  async createStockLocation(
    data: Omit<StockLocation, "id" | "created_at" | "updated_at">
  ): Promise<StockLocation> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const loc: StockLocation = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.stock_locations.push(loc);
    this.writeStore(store);
    return loc;
  }

  async updateStockLocation(
    id: string,
    patch: Partial<
      Omit<StockLocation, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<StockLocation> {
    const store = this.readStore();
    const idx = store.stock_locations.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error("Local de estoque não encontrado.");
    store.stock_locations[idx] = {
      ...store.stock_locations[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.stock_locations[idx];
  }

  async deleteStockLocation(id: string): Promise<void> {
    const store = this.readStore();
    store.stock_locations = store.stock_locations.filter((s) => s.id !== id);
    store.equipments = store.equipments.map((e) =>
      e.stock_location_id === id ? { ...e, stock_location_id: null } : e
    );
    this.writeStore(store);
  }

  // Equipments
  async listEquipments(companyId: string): Promise<Equipment[]> {
    const store = this.readStore();
    const borrowedIds = new Set(
      store.equipment_loans
        .filter((l) => l.borrower_company_id === companyId && l.status === "active")
        .map((l) => l.equipment_id)
    );
    return store.equipments
      .filter((e) => e.company_id === companyId || borrowedIds.has(e.id))
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async getEquipmentById(id: string): Promise<Equipment | null> {
    return this.readStore().equipments.find((e) => e.id === id) ?? null;
  }

  async getEquipmentByCode(
    companyId: string,
    code: string
  ): Promise<Equipment | null> {
    const norm = code.trim().toLowerCase();
    return (
      this.readStore().equipments.find(
        (e) =>
          e.company_id === companyId && e.code.trim().toLowerCase() === norm
      ) ?? null
    );
  }

  async createEquipment(
    data: Omit<Equipment, "id" | "created_at" | "updated_at">
  ): Promise<Equipment> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const item: Equipment = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.equipments.push(item);
    this.writeStore(store);
    return item;
  }

  async updateEquipment(
    id: string,
    patch: Partial<Omit<Equipment, "id" | "created_at" | "updated_at">>
  ): Promise<Equipment> {
    const store = this.readStore();
    const idx = store.equipments.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error("Equipamento não encontrado.");
    store.equipments[idx] = {
      ...store.equipments[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.equipments[idx];
  }

  async deleteEquipment(id: string): Promise<void> {
    const store = this.readStore();
    store.equipments = store.equipments.filter((e) => e.id !== id);
    store.allocations = store.allocations.filter((a) => a.equipment_id !== id);
    store.movement_logs = store.movement_logs.filter((m) => m.equipment_id !== id);
    this.writeStore(store);
  }

  async transferEquipmentBetweenCompanies(input: {
    equipmentId: string;
    toCompanyId: string;
    quantity: number;
    performedBy: string;
    notes?: string | null;
  }): Promise<string> {
    const store = this.readStore();
    const idx = store.equipments.findIndex((e) => e.id === input.equipmentId);
    if (idx === -1) throw new Error("Equipamento não encontrado.");
    const eq = store.equipments[idx];
    const now = new Date().toISOString();
    const destStock = store.stock_locations.find(
      (s) => s.company_id === input.toCompanyId
    );
    const fromCompanyId = eq.company_id;
    let targetId = eq.id;

    if (eq.tracking_type === "unique" || input.quantity === eq.total_quantity) {
      const hasDup = store.equipments.some(
        (e) =>
          e.company_id === input.toCompanyId &&
          e.code.toLowerCase() === eq.code.toLowerCase()
      );
      store.equipments[idx] = {
        ...eq,
        company_id: input.toCompanyId,
        code: hasDup ? `${eq.code}-TR-${randomUUID().slice(0, 4).toUpperCase()}` : eq.code,
        stock_location_id: destStock?.id ?? null,
        base_location: destStock?.name ?? "Depósito Central",
        updated_at: now,
      };
    } else {
      store.equipments[idx] = {
        ...eq,
        total_quantity: eq.total_quantity - input.quantity,
        updated_at: now,
      };
      const existingDest = store.equipments.find(
        (e) =>
          e.company_id === input.toCompanyId &&
          e.tracking_type === "bulk" &&
          e.code.toLowerCase() === eq.code.toLowerCase()
      );
      if (existingDest) {
        existingDest.total_quantity += input.quantity;
        existingDest.updated_at = now;
        targetId = existingDest.id;
      } else {
        targetId = randomUUID();
        store.equipments.push({
          ...eq,
          id: targetId,
          company_id: input.toCompanyId,
          stock_location_id: destStock?.id ?? null,
          base_location: destStock?.name ?? "Depósito Central",
          total_quantity: input.quantity,
          created_at: now,
          updated_at: now,
        });
      }
    }

    store.movement_logs.push(
      {
        id: randomUUID(),
        company_id: fromCompanyId,
        equipment_id: eq.id,
        action: "transfer_company",
        quantity: input.quantity,
        from_company_id: fromCompanyId,
        to_company_id: input.toCompanyId,
        from_event_id: null,
        from_location_id: null,
        to_event_id: null,
        to_location_id: null,
        performed_by: input.performedBy,
        notes: input.notes ?? null,
        created_at: now,
      },
      {
        id: randomUUID(),
        company_id: input.toCompanyId,
        equipment_id: targetId,
        action: "transfer_company",
        quantity: input.quantity,
        from_company_id: fromCompanyId,
        to_company_id: input.toCompanyId,
        from_event_id: null,
        from_location_id: null,
        to_event_id: null,
        to_location_id: null,
        performed_by: input.performedBy,
        notes: input.notes ?? null,
        created_at: now,
      }
    );

    this.writeStore(store);
    return targetId;
  }

  // Events
  async listEvents(companyId: string): Promise<EventRecord[]> {
    return this.readStore()
      .events.filter((e) => e.company_id === companyId)
      .sort(
        (a, b) =>
          new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
      );
  }

  async getEventById(id: string): Promise<EventRecord | null> {
    return this.readStore().events.find((e) => e.id === id) ?? null;
  }

  async createEvent(
    data: Omit<EventRecord, "id" | "created_at" | "updated_at">
  ): Promise<EventRecord> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const ev: EventRecord = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.events.push(ev);
    this.writeStore(store);
    return ev;
  }

  async updateEvent(
    id: string,
    patch: Partial<
      Omit<EventRecord, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<EventRecord> {
    const store = this.readStore();
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error("Evento não encontrado.");
    store.events[idx] = {
      ...store.events[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.events[idx];
  }

  async deleteEvent(id: string): Promise<void> {
    const store = this.readStore();
    store.events = store.events.filter((e) => e.id !== id);
    store.event_locations = store.event_locations.filter((l) => l.event_id !== id);
    store.allocations = store.allocations.filter((a) => a.event_id !== id);
    this.writeStore(store);
  }

  // Event Locations
  async listLocations(
    companyId: string,
    eventId?: string
  ): Promise<EventLocation[]> {
    return this.readStore()
      .event_locations.filter(
        (l) => l.company_id === companyId && (!eventId || l.event_id === eventId)
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async getLocationById(id: string): Promise<EventLocation | null> {
    return this.readStore().event_locations.find((l) => l.id === id) ?? null;
  }

  async createLocation(
    data: Omit<EventLocation, "id" | "created_at">
  ): Promise<EventLocation> {
    const store = this.readStore();
    const loc: EventLocation = {
      ...data,
      id: randomUUID(),
      created_at: new Date().toISOString(),
    };
    store.event_locations.push(loc);
    this.writeStore(store);
    return loc;
  }

  async updateLocation(
    id: string,
    patch: Partial<
      Omit<EventLocation, "id" | "company_id" | "event_id" | "created_at">
    >
  ): Promise<EventLocation> {
    const store = this.readStore();
    const idx = store.event_locations.findIndex((l) => l.id === id);
    if (idx === -1) throw new Error("Local não encontrado.");
    store.event_locations[idx] = { ...store.event_locations[idx], ...patch };
    this.writeStore(store);
    return store.event_locations[idx];
  }

  async deleteLocation(id: string): Promise<void> {
    const store = this.readStore();
    store.event_locations = store.event_locations.filter((l) => l.id !== id);
    this.writeStore(store);
  }

  // Allocations
  async listAllocations(filters: {
    companyId: string;
    eventId?: string;
    equipmentId?: string;
    statuses?: AllocationStatus[];
  }): Promise<Allocation[]> {
    return this.readStore()
      .allocations.filter((a) => {
        if (a.company_id !== filters.companyId) return false;
        if (filters.eventId && a.event_id !== filters.eventId) return false;
        if (filters.equipmentId && a.equipment_id !== filters.equipmentId) {
          return false;
        }
        if (
          filters.statuses &&
          filters.statuses.length > 0 &&
          !filters.statuses.includes(a.status)
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
  }

  async getAllocationById(id: string): Promise<Allocation | null> {
    return this.readStore().allocations.find((a) => a.id === id) ?? null;
  }

  async createAllocation(
    data: Omit<Allocation, "id" | "allocated_at" | "updated_at">
  ): Promise<Allocation> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const alloc: Allocation = {
      ...data,
      id: randomUUID(),
      allocated_at: now,
      updated_at: now,
    };
    store.allocations.push(alloc);
    this.writeStore(store);
    return alloc;
  }

  async updateAllocation(
    id: string,
    patch: Partial<
      Omit<Allocation, "id" | "company_id" | "allocated_at" | "updated_at">
    >
  ): Promise<Allocation> {
    const store = this.readStore();
    const idx = store.allocations.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error("Alocação não encontrada.");
    store.allocations[idx] = {
      ...store.allocations[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.allocations[idx];
  }

  async deleteAllocation(id: string): Promise<void> {
    const store = this.readStore();
    store.allocations = store.allocations.filter((a) => a.id !== id);
    this.writeStore(store);
  }

  // Loans
  async listLoans(filters: {
    companyId: string;
    equipmentId?: string;
    status?: LoanStatus;
  }): Promise<EquipmentLoan[]> {
    return this.readStore()
      .equipment_loans.filter((l) => {
        if (
          l.owner_company_id !== filters.companyId &&
          l.borrower_company_id !== filters.companyId
        ) {
          return false;
        }
        if (filters.equipmentId && l.equipment_id !== filters.equipmentId) {
          return false;
        }
        if (filters.status && l.status !== filters.status) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  }

  async getLoanById(id: string): Promise<EquipmentLoan | null> {
    return this.readStore().equipment_loans.find((l) => l.id === id) ?? null;
  }

  async createLoan(
    data: Omit<EquipmentLoan, "id" | "created_at" | "updated_at">
  ): Promise<EquipmentLoan> {
    const store = this.readStore();
    const now = new Date().toISOString();
    const loan: EquipmentLoan = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.equipment_loans.push(loan);
    this.writeStore(store);
    return loan;
  }

  async updateLoan(
    id: string,
    patch: Partial<Omit<EquipmentLoan, "id" | "created_at" | "updated_at">>
  ): Promise<EquipmentLoan> {
    const store = this.readStore();
    const idx = store.equipment_loans.findIndex((l) => l.id === id);
    if (idx === -1) throw new Error("Empréstimo não encontrado.");
    store.equipment_loans[idx] = {
      ...store.equipment_loans[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.equipment_loans[idx];
  }

  // Scheduled Moves
  async listScheduledMoves(filters: {
    companyId: string;
    eventId?: string;
    allocationId?: string;
    status?: ScheduledMoveStatus;
  }): Promise<ScheduledMove[]> {
    const list = this.readStore().scheduled_moves ?? [];
    return list
      .filter((s) => {
        if (s.company_id !== filters.companyId) return false;
        if (filters.eventId && s.event_id !== filters.eventId) return false;
        if (filters.allocationId && s.allocation_id !== filters.allocationId) {
          return false;
        }
        if (filters.status && s.status !== filters.status) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.scheduled_for).getTime() -
          new Date(b.scheduled_for).getTime()
      );
  }

  async getScheduledMoveById(id: string): Promise<ScheduledMove | null> {
    return (
      (this.readStore().scheduled_moves ?? []).find((s) => s.id === id) ?? null
    );
  }

  async createScheduledMove(
    data: Omit<ScheduledMove, "id" | "created_at" | "updated_at">
  ): Promise<ScheduledMove> {
    const store = this.readStore();
    if (!store.scheduled_moves) store.scheduled_moves = [];
    const now = new Date().toISOString();
    const move: ScheduledMove = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.scheduled_moves.push(move);
    this.writeStore(store);
    return move;
  }

  async updateScheduledMove(
    id: string,
    patch: Partial<
      Omit<ScheduledMove, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<ScheduledMove> {
    const store = this.readStore();
    if (!store.scheduled_moves) store.scheduled_moves = [];
    const idx = store.scheduled_moves.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error("Movimentação agendada não encontrada.");
    store.scheduled_moves[idx] = {
      ...store.scheduled_moves[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.writeStore(store);
    return store.scheduled_moves[idx];
  }

  // Movement Logs
  async listMovementLogs(filters: {
    companyId: string;
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]> {
    let items = this.readStore().movement_logs.filter(
      (m) => m.company_id === filters.companyId
    );
    if (filters.equipmentId) {
      items = items.filter((m) => m.equipment_id === filters.equipmentId);
    }
    if (filters.eventId) {
      items = items.filter(
        (m) =>
          m.from_event_id === filters.eventId || m.to_event_id === filters.eventId
      );
    }
    items.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    if (filters.limit && filters.limit > 0) {
      items = items.slice(0, filters.limit);
    }
    return items;
  }

  async createMovementLog(
    data: Omit<MovementLog, "id" | "created_at">
  ): Promise<MovementLog> {
    const store = this.readStore();
    const log: MovementLog = {
      ...data,
      id: randomUUID(),
      created_at: new Date().toISOString(),
    };
    store.movement_logs.push(log);
    this.writeStore(store);
    return log;
  }
}
