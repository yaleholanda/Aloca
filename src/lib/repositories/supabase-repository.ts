import type { SupabaseClient } from "@supabase/supabase-js";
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

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(result.error.message);
  }
  if (result.data === null) {
    throw new Error("Registro não retornado pelo Supabase.");
  }
  return result.data;
}

export class SupabaseRepository implements AlocaRepository {
  public readonly mode = "supabase" as const;

  constructor(private readonly db: SupabaseClient) {}

  // Companies
  async listCompanies(): Promise<Company[]> {
    const res = await this.db
      .from("companies")
      .select("*")
      .order("name", { ascending: true });
    return unwrap(res);
  }

  async getCompanyById(id: string): Promise<Company | null> {
    const res = await this.db
      .from("companies")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createCompanyWithAdmin(data: {
    name: string;
    document?: string | null;
  }): Promise<Company> {
    const res = await this.db.rpc("create_company_with_admin", {
      p_name: data.name,
      p_document: data.document ?? null,
    });
    return unwrap(res);
  }

  async updateCompany(
    id: string,
    patch: Partial<Omit<Company, "id" | "created_at" | "updated_at">>
  ): Promise<Company> {
    const res = await this.db
      .from("companies")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteCompany(id: string): Promise<void> {
    const res = await this.db.from("companies").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Company Members
  async listMembers(companyId: string): Promise<CompanyMember[]> {
    const res = await this.db
      .from("company_members")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });
    return unwrap(res);
  }

  async getMemberById(id: string): Promise<CompanyMember | null> {
    const res = await this.db
      .from("company_members")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createMember(
    data: Omit<CompanyMember, "id" | "created_at" | "updated_at">
  ): Promise<CompanyMember> {
    const res = await this.db
      .from("company_members")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateMember(
    id: string,
    patch: Partial<
      Omit<CompanyMember, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<CompanyMember> {
    const res = await this.db
      .from("company_members")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteMember(id: string): Promise<void> {
    const res = await this.db.from("company_members").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Stock Locations
  async listStockLocations(companyId: string): Promise<StockLocation[]> {
    const res = await this.db
      .from("stock_locations")
      .select("*")
      .eq("company_id", companyId)
      .order("name", { ascending: true });
    return unwrap(res);
  }

  async getStockLocationById(id: string): Promise<StockLocation | null> {
    const res = await this.db
      .from("stock_locations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createStockLocation(
    data: Omit<StockLocation, "id" | "created_at" | "updated_at">
  ): Promise<StockLocation> {
    const res = await this.db
      .from("stock_locations")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateStockLocation(
    id: string,
    patch: Partial<
      Omit<StockLocation, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<StockLocation> {
    const res = await this.db
      .from("stock_locations")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteStockLocation(id: string): Promise<void> {
    const res = await this.db.from("stock_locations").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Equipments (own company + active incoming loans visible via RLS)
  async listEquipments(companyId: string): Promise<Equipment[]> {
    const [ownRes, incomingLoansRes] = await Promise.all([
      this.db
        .from("equipments")
        .select("*")
        .eq("company_id", companyId)
        .order("code", { ascending: true }),
      this.db
        .from("equipment_loans")
        .select("equipment_id")
        .eq("borrower_company_id", companyId)
        .eq("status", "active"),
    ]);

    const own = unwrap(ownRes) as Equipment[];
    const incomingIds = Array.from(
      new Set(
        ((incomingLoansRes.data ?? []) as Array<{ equipment_id: string }>).map(
          (l) => l.equipment_id
        )
      )
    ).filter((id) => !own.some((e) => e.id === id));

    if (incomingIds.length === 0) {
      return own;
    }

    const borrowedRes = await this.db
      .from("equipments")
      .select("*")
      .in("id", incomingIds)
      .order("code", { ascending: true });

    const borrowed = borrowedRes.error ? [] : ((borrowedRes.data ?? []) as Equipment[]);
    return [...own, ...borrowed].sort((a, b) => a.code.localeCompare(b.code));
  }

  async getEquipmentById(id: string): Promise<Equipment | null> {
    const res = await this.db
      .from("equipments")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async getEquipmentByCode(
    companyId: string,
    code: string
  ): Promise<Equipment | null> {
    const res = await this.db
      .from("equipments")
      .select("*")
      .eq("company_id", companyId)
      .ilike("code", code.trim())
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createEquipment(
    data: Omit<Equipment, "id" | "created_at" | "updated_at">
  ): Promise<Equipment> {
    const res = await this.db
      .from("equipments")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateEquipment(
    id: string,
    patch: Partial<Omit<Equipment, "id" | "created_at" | "updated_at">>
  ): Promise<Equipment> {
    const res = await this.db
      .from("equipments")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteEquipment(id: string): Promise<void> {
    const res = await this.db.from("equipments").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  async transferEquipmentBetweenCompanies(input: {
    equipmentId: string;
    toCompanyId: string;
    quantity: number;
    performedBy: string;
    notes?: string | null;
  }): Promise<string> {
    const res = await this.db.rpc("transfer_equipment_between_companies", {
      p_equipment_id: input.equipmentId,
      p_to_company_id: input.toCompanyId,
      p_quantity: input.quantity,
      p_performed_by: input.performedBy,
      p_notes: input.notes ?? null,
    });
    return unwrap(res);
  }

  // Events
  async listEvents(companyId: string): Promise<EventRecord[]> {
    const res = await this.db
      .from("events")
      .select("*")
      .eq("company_id", companyId)
      .order("start_date", { ascending: false });
    return unwrap(res);
  }

  async getEventById(id: string): Promise<EventRecord | null> {
    const res = await this.db
      .from("events")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createEvent(
    data: Omit<EventRecord, "id" | "created_at" | "updated_at">
  ): Promise<EventRecord> {
    const res = await this.db.from("events").insert(data).select("*").single();
    return unwrap(res);
  }

  async updateEvent(
    id: string,
    patch: Partial<
      Omit<EventRecord, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<EventRecord> {
    const res = await this.db
      .from("events")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteEvent(id: string): Promise<void> {
    const res = await this.db.from("events").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Event Locations
  async listLocations(
    companyId: string,
    eventId?: string
  ): Promise<EventLocation[]> {
    let query = this.db
      .from("event_locations")
      .select("*")
      .eq("company_id", companyId)
      .order("name", { ascending: true });
    if (eventId) {
      query = query.eq("event_id", eventId);
    }
    const res = await query;
    return unwrap(res);
  }

  async getLocationById(id: string): Promise<EventLocation | null> {
    const res = await this.db
      .from("event_locations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createLocation(
    data: Omit<EventLocation, "id" | "created_at">
  ): Promise<EventLocation> {
    const res = await this.db
      .from("event_locations")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateLocation(
    id: string,
    patch: Partial<
      Omit<EventLocation, "id" | "company_id" | "event_id" | "created_at">
    >
  ): Promise<EventLocation> {
    const res = await this.db
      .from("event_locations")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteLocation(id: string): Promise<void> {
    const res = await this.db.from("event_locations").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Allocations
  async listAllocations(filters: {
    companyId: string;
    eventId?: string;
    equipmentId?: string;
    statuses?: AllocationStatus[];
  }): Promise<Allocation[]> {
    let query = this.db
      .from("allocations")
      .select("*")
      .eq("company_id", filters.companyId)
      .order("updated_at", { ascending: false });
    if (filters.eventId) query = query.eq("event_id", filters.eventId);
    if (filters.equipmentId) {
      query = query.eq("equipment_id", filters.equipmentId);
    }
    if (filters.statuses && filters.statuses.length > 0) {
      query = query.in("status", filters.statuses);
    }
    const res = await query;
    return unwrap(res);
  }

  async getAllocationById(id: string): Promise<Allocation | null> {
    const res = await this.db
      .from("allocations")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createAllocation(
    data: Omit<Allocation, "id" | "allocated_at" | "updated_at">
  ): Promise<Allocation> {
    const res = await this.db
      .from("allocations")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateAllocation(
    id: string,
    patch: Partial<
      Omit<Allocation, "id" | "company_id" | "allocated_at" | "updated_at">
    >
  ): Promise<Allocation> {
    const res = await this.db
      .from("allocations")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  async deleteAllocation(id: string): Promise<void> {
    const res = await this.db.from("allocations").delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // Loans
  async listLoans(filters: {
    companyId: string;
    equipmentId?: string;
    status?: LoanStatus;
  }): Promise<EquipmentLoan[]> {
    let query = this.db
      .from("equipment_loans")
      .select("*")
      .or(
        `owner_company_id.eq.${filters.companyId},borrower_company_id.eq.${filters.companyId}`
      )
      .order("created_at", { ascending: false });
    if (filters.equipmentId) {
      query = query.eq("equipment_id", filters.equipmentId);
    }
    if (filters.status) {
      query = query.eq("status", filters.status);
    }
    const res = await query;
    return unwrap(res);
  }

  async getLoanById(id: string): Promise<EquipmentLoan | null> {
    const res = await this.db
      .from("equipment_loans")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createLoan(
    data: Omit<EquipmentLoan, "id" | "created_at" | "updated_at">
  ): Promise<EquipmentLoan> {
    const res = await this.db
      .from("equipment_loans")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateLoan(
    id: string,
    patch: Partial<Omit<EquipmentLoan, "id" | "created_at" | "updated_at">>
  ): Promise<EquipmentLoan> {
    const res = await this.db
      .from("equipment_loans")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  // Scheduled Moves
  async listScheduledMoves(filters: {
    companyId: string;
    eventId?: string;
    allocationId?: string;
    status?: ScheduledMoveStatus;
  }): Promise<ScheduledMove[]> {
    let query = this.db
      .from("scheduled_moves")
      .select("*")
      .eq("company_id", filters.companyId)
      .order("scheduled_for", { ascending: true });
    if (filters.eventId) query = query.eq("event_id", filters.eventId);
    if (filters.allocationId) {
      query = query.eq("allocation_id", filters.allocationId);
    }
    if (filters.status) query = query.eq("status", filters.status);
    const res = await query;
    return unwrap(res);
  }

  async getScheduledMoveById(id: string): Promise<ScheduledMove | null> {
    const res = await this.db
      .from("scheduled_moves")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createScheduledMove(
    data: Omit<ScheduledMove, "id" | "created_at" | "updated_at">
  ): Promise<ScheduledMove> {
    const res = await this.db
      .from("scheduled_moves")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }

  async updateScheduledMove(
    id: string,
    patch: Partial<
      Omit<ScheduledMove, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<ScheduledMove> {
    const res = await this.db
      .from("scheduled_moves")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    return unwrap(res);
  }

  // Movement Logs
  async listMovementLogs(filters: {
    companyId: string;
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]> {
    let query = this.db
      .from("movement_logs")
      .select("*")
      .eq("company_id", filters.companyId)
      .order("created_at", { ascending: false });
    if (filters.equipmentId) {
      query = query.eq("equipment_id", filters.equipmentId);
    }
    if (filters.eventId) {
      query = query.or(
        `from_event_id.eq.${filters.eventId},to_event_id.eq.${filters.eventId}`
      );
    }
    if (filters.limit && filters.limit > 0) {
      query = query.limit(filters.limit);
    }
    const res = await query;
    return unwrap(res);
  }

  async createMovementLog(
    data: Omit<MovementLog, "id" | "created_at">
  ): Promise<MovementLog> {
    const res = await this.db
      .from("movement_logs")
      .insert(data)
      .select("*")
      .single();
    return unwrap(res);
  }
}
