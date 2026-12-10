import type {
  Allocation,
  Equipment,
  EventLocation,
  EventRecord,
  MovementLog,
} from "@/types/domain";

export interface AlocaRepository {
  readonly mode: "supabase" | "local";

  // Equipments
  listEquipments(): Promise<Equipment[]>;
  getEquipmentById(id: string): Promise<Equipment | null>;
  getEquipmentByCode(code: string): Promise<Equipment | null>;
  createEquipment(
    data: Omit<Equipment, "id" | "created_at" | "updated_at">
  ): Promise<Equipment>;
  updateEquipment(
    id: string,
    patch: Partial<Omit<Equipment, "id" | "created_at" | "updated_at">>
  ): Promise<Equipment>;
  deleteEquipment(id: string): Promise<void>;

  // Events
  listEvents(): Promise<EventRecord[]>;
  getEventById(id: string): Promise<EventRecord | null>;
  createEvent(
    data: Omit<EventRecord, "id" | "created_at" | "updated_at">
  ): Promise<EventRecord>;
  updateEvent(
    id: string,
    patch: Partial<Omit<EventRecord, "id" | "created_at" | "updated_at">>
  ): Promise<EventRecord>;
  deleteEvent(id: string): Promise<void>;

  // Event Locations
  listLocations(eventId?: string): Promise<EventLocation[]>;
  getLocationById(id: string): Promise<EventLocation | null>;
  createLocation(
    data: Omit<EventLocation, "id" | "created_at">
  ): Promise<EventLocation>;
  updateLocation(
    id: string,
    patch: Partial<Omit<EventLocation, "id" | "event_id" | "created_at">>
  ): Promise<EventLocation>;
  deleteLocation(id: string): Promise<void>;

  // Allocations
  listAllocations(filters?: {
    eventId?: string;
    equipmentId?: string;
    status?: "allocated" | "returned";
  }): Promise<Allocation[]>;
  getAllocationById(id: string): Promise<Allocation | null>;
  createAllocation(
    data: Omit<Allocation, "id" | "allocated_at" | "updated_at">
  ): Promise<Allocation>;
  updateAllocation(
    id: string,
    patch: Partial<Omit<Allocation, "id" | "allocated_at" | "updated_at">>
  ): Promise<Allocation>;
  deleteAllocation(id: string): Promise<void>;

  // Movement Logs
  listMovementLogs(filters?: {
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]>;
  createMovementLog(
    data: Omit<MovementLog, "id" | "created_at">
  ): Promise<MovementLog>;
}
