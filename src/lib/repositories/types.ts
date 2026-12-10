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

export interface AlocaRepository {
  readonly mode: "supabase" | "local";

  // Companies
  listCompanies(): Promise<Company[]>;
  getCompanyById(id: string): Promise<Company | null>;
  createCompanyWithAdmin(data: {
    name: string;
    document?: string | null;
    adminUserId: string;
    adminEmail: string;
    adminFullName: string;
  }): Promise<Company>;
  updateCompany(
    id: string,
    patch: Partial<Omit<Company, "id" | "created_at" | "updated_at">>
  ): Promise<Company>;
  deleteCompany(id: string): Promise<void>;

  // Company Members (Users)
  listMembers(companyId: string): Promise<CompanyMember[]>;
  getMemberById(id: string): Promise<CompanyMember | null>;
  createMember(
    data: Omit<CompanyMember, "id" | "created_at" | "updated_at">
  ): Promise<CompanyMember>;
  updateMember(
    id: string,
    patch: Partial<Omit<CompanyMember, "id" | "company_id" | "created_at" | "updated_at">>
  ): Promise<CompanyMember>;
  deleteMember(id: string): Promise<void>;

  // Stock Locations
  listStockLocations(companyId: string): Promise<StockLocation[]>;
  getStockLocationById(id: string): Promise<StockLocation | null>;
  createStockLocation(
    data: Omit<StockLocation, "id" | "created_at" | "updated_at">
  ): Promise<StockLocation>;
  updateStockLocation(
    id: string,
    patch: Partial<Omit<StockLocation, "id" | "company_id" | "created_at" | "updated_at">>
  ): Promise<StockLocation>;
  deleteStockLocation(id: string): Promise<void>;

  // Equipments
  listEquipments(companyId: string): Promise<Equipment[]>;
  getEquipmentById(id: string): Promise<Equipment | null>;
  getEquipmentByCode(companyId: string, code: string): Promise<Equipment | null>;
  createEquipment(
    data: Omit<Equipment, "id" | "created_at" | "updated_at">
  ): Promise<Equipment>;
  updateEquipment(
    id: string,
    patch: Partial<Omit<Equipment, "id" | "created_at" | "updated_at">>
  ): Promise<Equipment>;
  deleteEquipment(id: string): Promise<void>;
  transferEquipmentBetweenCompanies(input: {
    equipmentId: string;
    toCompanyId: string;
    quantity: number;
    performedBy: string;
    notes?: string | null;
  }): Promise<string>;

  // Events
  listEvents(companyId: string): Promise<EventRecord[]>;
  getEventById(id: string): Promise<EventRecord | null>;
  createEvent(
    data: Omit<EventRecord, "id" | "created_at" | "updated_at">
  ): Promise<EventRecord>;
  updateEvent(
    id: string,
    patch: Partial<Omit<EventRecord, "id" | "company_id" | "created_at" | "updated_at">>
  ): Promise<EventRecord>;
  deleteEvent(id: string): Promise<void>;

  // Event Locations
  listLocations(companyId: string, eventId?: string): Promise<EventLocation[]>;
  getLocationById(id: string): Promise<EventLocation | null>;
  createLocation(
    data: Omit<EventLocation, "id" | "created_at">
  ): Promise<EventLocation>;
  updateLocation(
    id: string,
    patch: Partial<Omit<EventLocation, "id" | "company_id" | "event_id" | "created_at">>
  ): Promise<EventLocation>;
  deleteLocation(id: string): Promise<void>;

  // Allocations (reserved / allocated / returned)
  listAllocations(filters: {
    companyId: string;
    eventId?: string;
    equipmentId?: string;
    statuses?: AllocationStatus[];
  }): Promise<Allocation[]>;
  getAllocationById(id: string): Promise<Allocation | null>;
  createAllocation(
    data: Omit<Allocation, "id" | "allocated_at" | "updated_at">
  ): Promise<Allocation>;
  updateAllocation(
    id: string,
    patch: Partial<Omit<Allocation, "id" | "company_id" | "allocated_at" | "updated_at">>
  ): Promise<Allocation>;
  deleteAllocation(id: string): Promise<void>;

  // Equipment Loans between companies
  listLoans(filters: {
    companyId: string;
    equipmentId?: string;
    status?: LoanStatus;
  }): Promise<EquipmentLoan[]>;
  getLoanById(id: string): Promise<EquipmentLoan | null>;
  createLoan(
    data: Omit<EquipmentLoan, "id" | "created_at" | "updated_at">
  ): Promise<EquipmentLoan>;
  updateLoan(
    id: string,
    patch: Partial<Omit<EquipmentLoan, "id" | "created_at" | "updated_at">>
  ): Promise<EquipmentLoan>;

  // Scheduled Moves inside Events
  listScheduledMoves(filters: {
    companyId: string;
    eventId?: string;
    allocationId?: string;
    status?: ScheduledMoveStatus;
  }): Promise<ScheduledMove[]>;
  getScheduledMoveById(id: string): Promise<ScheduledMove | null>;
  createScheduledMove(
    data: Omit<ScheduledMove, "id" | "created_at" | "updated_at">
  ): Promise<ScheduledMove>;
  updateScheduledMove(
    id: string,
    patch: Partial<
      Omit<ScheduledMove, "id" | "company_id" | "created_at" | "updated_at">
    >
  ): Promise<ScheduledMove>;

  // Movement Logs
  listMovementLogs(filters: {
    companyId: string;
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]>;
  createMovementLog(
    data: Omit<MovementLog, "id" | "created_at">
  ): Promise<MovementLog>;
}
