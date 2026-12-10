import { getSupabaseServerClient } from "@/lib/supabase/client";
import type {
  Allocation,
  Equipment,
  EventLocation,
  EventRecord,
  MovementLog,
} from "@/types/domain";
import type { AlocaRepository } from "./types";

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(`Erro no banco Supabase: ${result.error.message}`);
  }
  if (result.data === null) {
    throw new Error("Registro não retornado pelo Supabase.");
  }
  return result.data;
}

export class SupabaseRepository implements AlocaRepository {
  public readonly mode = "supabase" as const;

  private get db() {
    return getSupabaseServerClient();
  }

  // Equipments
  async listEquipments(): Promise<Equipment[]> {
    const res = await this.db
      .from("equipments")
      .select("*")
      .order("code", { ascending: true });
    return unwrap(res);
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

  async getEquipmentByCode(code: string): Promise<Equipment | null> {
    const res = await this.db
      .from("equipments")
      .select("*")
      .ilike("code", code.trim())
      .maybeSingle();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async createEquipment(
    data: Omit<Equipment, "id" | "created_at" | "updated_at">
  ): Promise<Equipment> {
    const res = await this.db.from("equipments").insert(data).select("*").single();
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

  // Events
  async listEvents(): Promise<EventRecord[]> {
    const res = await this.db
      .from("events")
      .select("*")
      .order("start_date", { ascending: false });
    return unwrap(res);
  }

  async getEventById(id: string): Promise<EventRecord | null> {
    const res = await this.db.from("events").select("*").eq("id", id).maybeSingle();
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
    patch: Partial<Omit<EventRecord, "id" | "created_at" | "updated_at">>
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
  async listLocations(eventId?: string): Promise<EventLocation[]> {
    let query = this.db.from("event_locations").select("*").order("name", { ascending: true });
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
    patch: Partial<Omit<EventLocation, "id" | "event_id" | "created_at">>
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
  async listAllocations(filters?: {
    eventId?: string;
    equipmentId?: string;
    status?: "allocated" | "returned";
  }): Promise<Allocation[]> {
    let query = this.db
      .from("allocations")
      .select("*")
      .order("updated_at", { ascending: false });
    if (filters?.eventId) query = query.eq("event_id", filters.eventId);
    if (filters?.equipmentId) query = query.eq("equipment_id", filters.equipmentId);
    if (filters?.status) query = query.eq("status", filters.status);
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
    patch: Partial<Omit<Allocation, "id" | "allocated_at" | "updated_at">>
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

  // Movement Logs
  async listMovementLogs(filters?: {
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]> {
    let query = this.db
      .from("movement_logs")
      .select("*")
      .order("created_at", { ascending: false });
    if (filters?.equipmentId) {
      query = query.eq("equipment_id", filters.equipmentId);
    }
    if (filters?.eventId) {
      query = query.or(
        `from_event_id.eq.${filters.eventId},to_event_id.eq.${filters.eventId}`
      );
    }
    if (filters?.limit && filters.limit > 0) {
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
