export type TrackingType = "unique" | "bulk";
export type EquipmentStatus = "available" | "maintenance" | "retired";
export type EventStatus = "planned" | "active" | "completed" | "cancelled";
export type AllocationStatus = "allocated" | "returned";
export type MovementAction =
  | "allocate"
  | "move_location"
  | "transfer_event"
  | "return"
  | "status_change";

export const EQUIPMENT_CATEGORIES = [
  "Áudio",
  "Iluminação",
  "Vídeo / LED",
  "Estrutura / Rigging",
  "Energia",
  "TI / Rede",
  "Comunicação / Rádio",
  "Cabos / Acessórios",
  "Mobiliário",
  "Outros",
] as const;

export interface Equipment {
  id: string;
  code: string;
  name: string;
  category: string;
  tracking_type: TrackingType;
  serial_number: string | null;
  total_quantity: number;
  status: EquipmentStatus;
  brand: string | null;
  model: string | null;
  base_location: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventRecord {
  id: string;
  name: string;
  client_name: string | null;
  venue_name: string;
  start_date: string;
  end_date: string;
  status: EventStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventLocation {
  id: string;
  event_id: string;
  name: string;
  description: string | null;
  responsible_person: string | null;
  created_at: string;
}

export interface Allocation {
  id: string;
  equipment_id: string;
  event_id: string;
  current_location_id: string;
  quantity: number;
  status: AllocationStatus;
  assigned_by: string | null;
  notes: string | null;
  allocated_at: string;
  returned_at: string | null;
  updated_at: string;
}

export interface MovementLog {
  id: string;
  equipment_id: string;
  action: MovementAction;
  quantity: number;
  from_event_id: string | null;
  from_location_id: string | null;
  to_event_id: string | null;
  to_location_id: string | null;
  performed_by: string;
  notes: string | null;
  created_at: string;
}

// Enriched read models for UI
export interface AllocationPosition {
  allocation_id: string;
  event_id: string;
  event_name: string;
  event_status: EventStatus;
  location_id: string;
  location_name: string;
  quantity: number;
  allocated_at: string;
}

export interface EquipmentWithAvailability extends Equipment {
  allocated_quantity: number;
  available_quantity: number;
  active_positions: AllocationPosition[];
}

export interface EnrichedAllocation extends Allocation {
  equipment: Equipment;
  event: EventRecord;
  location: EventLocation;
}

export interface EnrichedMovementLog extends MovementLog {
  equipment_code: string;
  equipment_name: string;
  equipment_tracking_type: TrackingType;
  from_event_name: string | null;
  from_location_name: string | null;
  to_event_name: string | null;
  to_location_name: string | null;
}

export interface EventSummary extends EventRecord {
  locations_count: number;
  allocated_items_count: number;
  allocated_units_count: number;
}

export interface EventDetail extends EventRecord {
  locations: EventLocation[];
  allocations: EnrichedAllocation[];
  movements: EnrichedMovementLog[];
}

export interface DashboardData {
  storage_mode: "supabase" | "local";
  app_version: string;
  kpis: {
    total_equipment_records: number;
    total_units: number;
    allocated_units: number;
    available_units: number;
    maintenance_records: number;
    active_events: number;
    planned_events: number;
    total_movements: number;
  };
  active_and_upcoming_events: EventSummary[];
  recent_movements: EnrichedMovementLog[];
}
