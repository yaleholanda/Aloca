import type { RolePermissions } from "@/lib/auth/permissions";

export type UserRole = "admin" | "supervisor" | "operator";
export type MemberStatus = "active" | "invited" | "inactive";
export type TrackingType = "unique" | "bulk";
export type EquipmentStatus = "available" | "maintenance" | "retired";
export type EventStatus = "planned" | "active" | "completed" | "cancelled";
export type AllocationStatus = "reserved" | "allocated" | "returned";
export type ReturnCondition = "ok" | "damaged" | "missing_parts";
export type LoanStatus = "active" | "returned";
export type LoanBorrowerType = "company" | "user";
export type ScheduledMoveStatus = "pending" | "executed" | "cancelled";
export type MovementAction =
  | "reserve"
  | "allocate"
  | "move_location"
  | "transfer_event"
  | "return"
  | "status_change"
  | "retire"
  | "transfer_company"
  | "loan_out"
  | "loan_return";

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

export interface Company {
  id: string;
  name: string;
  document: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyMember {
  id: string;
  company_id: string;
  user_id: string | null;
  email: string;
  full_name: string;
  role: UserRole;
  status: MemberStatus;
  created_at: string;
  updated_at: string;
}

export interface StockLocation {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockLocationAllocationRef {
  allocation_id: string;
  equipment_id: string;
  equipment_code: string;
  equipment_name: string;
  event_id: string;
  event_name: string;
  location_name: string;
  quantity: number;
  status: "reserved" | "allocated";
}

export interface StockLocationLoanRef {
  loan_id: string;
  equipment_id: string;
  equipment_code: string;
  equipment_name: string;
  borrower_type: LoanBorrowerType;
  borrower_name: string;
  borrower_email: string | null;
  quantity: number;
  expected_return_date: string | null;
  created_at: string;
}

export interface StockLocationWithStats extends StockLocation {
  equipment_records_count: number;
  total_units: number;
  in_events_units: number;
  reserved_units: number;
  loaned_users_units: number;
  ceded_companies_units: number;
  reserved_details: StockLocationAllocationRef[];
  in_events_details: StockLocationAllocationRef[];
  loaned_users_details: StockLocationLoanRef[];
  ceded_companies_details: StockLocationLoanRef[];
}

export interface Equipment {
  id: string;
  company_id: string;
  stock_location_id: string | null;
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
  company_id: string;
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
  company_id: string;
  event_id: string;
  name: string;
  description: string | null;
  responsible_person: string | null;
  operating_start_time: string | null;
  operating_end_time: string | null;
  operating_hours_notes: string | null;
  created_at: string;
}

export interface Allocation {
  id: string;
  company_id: string;
  equipment_id: string;
  event_id: string;
  current_location_id: string;
  quantity: number;
  status: AllocationStatus;
  assigned_by: string | null;
  notes: string | null;
  allocated_at: string;
  returned_at: string | null;
  return_condition: ReturnCondition | null;
  return_notes: string | null;
  checked_by: string | null;
  checked_at: string | null;
  updated_at: string;
}

export interface EquipmentLoan {
  id: string;
  equipment_id: string;
  owner_company_id: string;
  borrower_type: LoanBorrowerType;
  borrower_company_id: string | null;
  borrower_member_id: string | null;
  borrower_user_name: string | null;
  borrower_user_email: string | null;
  quantity: number;
  status: LoanStatus;
  loaned_by: string;
  expected_return_date: string | null;
  returned_at: string | null;
  returned_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MovementLog {
  id: string;
  company_id: string;
  equipment_id: string;
  action: MovementAction;
  quantity: number;
  from_company_id: string | null;
  to_company_id: string | null;
  from_event_id: string | null;
  from_location_id: string | null;
  to_event_id: string | null;
  to_location_id: string | null;
  performed_by: string;
  notes: string | null;
  created_at: string;
}

export interface ActorContext {
  userId: string;
  email: string;
  fullName: string;
  companyId: string;
  role: UserRole;
}

export interface SessionContext {
  authenticated: boolean;
  storageMode: "supabase" | "local";
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
  };
  activeCompany: Company | null;
  activeRole: UserRole | null;
  permissions: RolePermissions | null;
  memberships: Array<CompanyMember & { company_name: string }>;
  needsOnboarding: boolean;
}

// Enriched read models
export interface AllocationPosition {
  allocation_id: string;
  event_id: string;
  event_name: string;
  event_status: EventStatus;
  location_id: string;
  location_name: string;
  quantity: number;
  status: AllocationStatus;
  allocated_at: string;
}

export interface EnrichedEquipmentLoan extends EquipmentLoan {
  equipment_code: string;
  equipment_name: string;
  equipment_tracking_type: TrackingType;
  owner_company_name: string;
  borrower_company_name: string | null;
  borrower_display_name: string;
  direction: "outgoing" | "incoming";
}

export interface EquipmentWithAvailability extends Equipment {
  is_borrowed: boolean;
  owner_company_name?: string;
  borrowed_quantity: number;
  loaned_out_quantity: number;
  reserved_quantity: number;
  allocated_quantity: number;
  available_quantity: number;
  active_positions: AllocationPosition[];
  active_loans_out: Array<{
    loan_id: string;
    borrower_type: LoanBorrowerType;
    borrower_company_id: string | null;
    borrower_name: string;
    quantity: number;
    expected_return_date: string | null;
  }>;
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
  from_company_name: string | null;
  to_company_name: string | null;
  from_event_name: string | null;
  from_location_name: string | null;
  to_event_name: string | null;
  to_location_name: string | null;
}

export interface EventSummary extends EventRecord {
  locations_count: number;
  reserved_units_count: number;
  allocated_items_count: number;
  allocated_units_count: number;
  pending_return_units_count: number;
  awaiting_return: boolean;
}

export interface ScheduledMove {
  id: string;
  company_id: string;
  event_id: string;
  allocation_id: string | null;
  equipment_id: string;
  from_location_id: string;
  to_location_id: string;
  quantity: number;
  scheduled_for: string;
  status: ScheduledMoveStatus;
  scheduled_by: string;
  executed_at: string | null;
  executed_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrichedScheduledMove extends ScheduledMove {
  equipment_code: string;
  equipment_name: string;
  equipment_tracking_type: TrackingType;
  from_location_name: string;
  to_location_name: string;
}

export interface EventDetail extends EventRecord {
  locations: EventLocation[];
  allocations: EnrichedAllocation[];
  returned_allocations: EnrichedAllocation[];
  scheduled_moves: EnrichedScheduledMove[];
  movements: EnrichedMovementLog[];
  pending_return_units_count: number;
  awaiting_return: boolean;
}

export interface DashboardData {
  storage_mode: "supabase" | "local";
  app_version: string;
  company_name: string;
  role: UserRole;
  kpis: {
    total_equipment_records: number;
    total_units: number;
    reserved_units: number;
    allocated_units: number;
    loaned_out_units: number;
    available_units: number;
    maintenance_records: number;
    active_events: number;
    planned_events: number;
    awaiting_return_events: number;
    total_movements: number;
  };
  active_and_upcoming_events: EventSummary[];
  recent_movements: EnrichedMovementLog[];
}

export interface PendingLoanItem extends EnrichedEquipmentLoan {
  is_overdue: boolean;
}

export interface PendenciesData {
  summary: {
    total_items: number;
    total_units: number;
    event_items: number;
    event_units: number;
    user_loan_items: number;
    user_loan_units: number;
    company_loan_items: number;
    company_loan_units: number;
    overdue_items: number;
  };
  event_returns: EnrichedAllocation[];
  user_loans: PendingLoanItem[];
  company_loans: PendingLoanItem[];
}
