import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import type {
  Allocation,
  Equipment,
  EventLocation,
  EventRecord,
  MovementLog,
} from "@/types/domain";
import type { AlocaRepository } from "./types";

interface LocalStoreData {
  equipments: Equipment[];
  events: EventRecord[];
  event_locations: EventLocation[];
  allocations: Allocation[];
  movement_logs: MovementLog[];
}

function createInitialSeedData(): LocalStoreData {
  const now = new Date();
  const iso = (offsetHours: number) =>
    new Date(now.getTime() + offsetHours * 3600_000).toISOString();

  const eq1Id = randomUUID();
  const eq2Id = randomUUID();
  const eq3Id = randomUUID();
  const eq4Id = randomUUID();
  const eq5Id = randomUUID();

  const ev1Id = randomUUID();
  const ev2Id = randomUUID();

  const loc1A = randomUUID();
  const loc1B = randomUUID();
  const loc1C = randomUUID();
  const loc2A = randomUUID();
  const loc2B = randomUUID();

  const alloc1 = randomUUID();
  const alloc2 = randomUUID();
  const alloc3 = randomUUID();
  const alloc4 = randomUUID();

  return {
    equipments: [
      {
        id: eq1Id,
        code: "AUD-001",
        name: "Mesa de Som Digital Yamaha TF5",
        category: "Áudio",
        tracking_type: "unique",
        serial_number: "YMH-TF5-90841",
        total_quantity: 1,
        status: "available",
        brand: "Yamaha",
        model: "TF5",
        base_location: "Galpão Central - Rack A1",
        notes: "Acompanha case rígido e fonte redundante.",
        created_at: iso(-72),
        updated_at: iso(-2),
      },
      {
        id: eq2Id,
        code: "AUD-002",
        name: "Caixa Ativa JBL PRX915",
        category: "Áudio",
        tracking_type: "unique",
        serial_number: "JBL-915-44210",
        total_quantity: 1,
        status: "available",
        brand: "JBL",
        model: "PRX915",
        base_location: "Galpão Central - Ala Áudio",
        notes: null,
        created_at: iso(-70),
        updated_at: iso(-5),
      },
      {
        id: eq3Id,
        code: "CAB-XLR-10M",
        name: "Cabo XLR Balanceado 10m",
        category: "Cabos / Acessórios",
        tracking_type: "bulk",
        serial_number: null,
        total_quantity: 30,
        status: "available",
        brand: "Santo Angelo",
        model: "Ninja 10m",
        base_location: "Galpão Central - Baú Cabos #2",
        notes: "Lote conferido na revisão trimestral.",
        created_at: iso(-65),
        updated_at: iso(-1),
      },
      {
        id: eq4Id,
        code: "RAD-HT-01",
        name: "Rádio Comunicador Motorola EP450",
        category: "Comunicação / Rádio",
        tracking_type: "bulk",
        serial_number: null,
        total_quantity: 16,
        status: "available",
        brand: "Motorola",
        model: "EP450",
        base_location: "Sala de TI - Carregador Múltiplo",
        notes: "Entregar sempre com fone auricular e bateria reserva.",
        created_at: iso(-60),
        updated_at: iso(-3),
      },
      {
        id: eq5Id,
        code: "VID-LED-04",
        name: "Projetor Laser Epson 7000 Lúmens",
        category: "Vídeo / LED",
        tracking_type: "unique",
        serial_number: "EPS-L700-1129",
        total_quantity: 1,
        status: "maintenance",
        brand: "Epson",
        model: "EB-PU1007B",
        base_location: "Bancada Técnica",
        notes: "Limpeza preventiva do bloco óptico.",
        created_at: iso(-50),
        updated_at: iso(-10),
      },
    ],
    events: [
      {
        id: ev1Id,
        name: "Festival Conexão Tech 2026",
        client_name: "Conexão Produções",
        venue_name: "Centro de Convenções Sul",
        start_date: iso(-12),
        end_date: iso(48),
        status: "active",
        notes: "Montagem concluída; operação em 3 setores simultâneos.",
        created_at: iso(-48),
        updated_at: iso(-12),
      },
      {
        id: ev2Id,
        name: "Fórum Corporativo Summit",
        client_name: "Grupo Horizonte",
        venue_name: "Hotel Grand Plaza",
        start_date: iso(72),
        end_date: iso(120),
        status: "planned",
        notes: "Check-in técnico previsto para véspera às 14h.",
        created_at: iso(-24),
        updated_at: iso(-24),
      },
    ],
    event_locations: [
      {
        id: loc1A,
        event_id: ev1Id,
        name: "Base / Check-in do Evento",
        description: "Doca de carga e conferência de entrada",
        responsible_person: "Marina Costa",
        created_at: iso(-48),
      },
      {
        id: loc1B,
        event_id: ev1Id,
        name: "Palco Principal",
        description: "Auditório central - House Mix e palco",
        responsible_person: "Carlos Mendes",
        created_at: iso(-48),
      },
      {
        id: loc1C,
        event_id: ev1Id,
        name: "Backstage / Produção",
        description: "Camarins e coordenação técnica",
        responsible_person: "Rafael Lima",
        created_at: iso(-48),
      },
      {
        id: loc2A,
        event_id: ev2Id,
        name: "Base / Check-in do Evento",
        description: "Recepção de equipamentos - Subsolo",
        responsible_person: "Marina Costa",
        created_at: iso(-24),
      },
      {
        id: loc2B,
        event_id: ev2Id,
        name: "Plenária Principal",
        description: "Salão Nobre - 2º andar",
        responsible_person: "Carlos Mendes",
        created_at: iso(-24),
      },
    ],
    allocations: [
      {
        id: alloc1,
        equipment_id: eq1Id,
        event_id: ev1Id,
        current_location_id: loc1B,
        quantity: 1,
        status: "allocated",
        assigned_by: "Carlos Mendes",
        notes: "Instalada na House Mix",
        allocated_at: iso(-10),
        returned_at: null,
        updated_at: iso(-4),
      },
      {
        id: alloc2,
        equipment_id: eq3Id,
        event_id: ev1Id,
        current_location_id: loc1B,
        quantity: 12,
        status: "allocated",
        assigned_by: "Carlos Mendes",
        notes: "Linhas de microfone e retorno de palco",
        allocated_at: iso(-10),
        returned_at: null,
        updated_at: iso(-3),
      },
      {
        id: alloc3,
        equipment_id: eq3Id,
        event_id: ev1Id,
        current_location_id: loc1C,
        quantity: 6,
        status: "allocated",
        assigned_by: "Rafael Lima",
        notes: "Reserva técnica no backstage",
        allocated_at: iso(-10),
        returned_at: null,
        updated_at: iso(-3),
      },
      {
        id: alloc4,
        equipment_id: eq4Id,
        event_id: ev1Id,
        current_location_id: loc1C,
        quantity: 10,
        status: "allocated",
        assigned_by: "Marina Costa",
        notes: "Equipe de produção e palco",
        allocated_at: iso(-8),
        returned_at: null,
        updated_at: iso(-8),
      },
    ],
    movement_logs: [
      {
        id: randomUUID(),
        equipment_id: eq1Id,
        action: "allocate",
        quantity: 1,
        from_event_id: null,
        from_location_id: null,
        to_event_id: ev1Id,
        to_location_id: loc1A,
        performed_by: "Marina Costa",
        notes: "Check-in inicial na doca do evento",
        created_at: iso(-10),
      },
      {
        id: randomUUID(),
        equipment_id: eq1Id,
        action: "move_location",
        quantity: 1,
        from_event_id: ev1Id,
        from_location_id: loc1A,
        to_event_id: ev1Id,
        to_location_id: loc1B,
        performed_by: "Carlos Mendes",
        notes: "Levada da doca para a House Mix do Palco Principal",
        created_at: iso(-4),
      },
      {
        id: randomUUID(),
        equipment_id: eq3Id,
        action: "allocate",
        quantity: 18,
        from_event_id: null,
        from_location_id: null,
        to_event_id: ev1Id,
        to_location_id: loc1B,
        performed_by: "Carlos Mendes",
        notes: "Alocação de lote para montagem de áudio",
        created_at: iso(-9),
      },
      {
        id: randomUUID(),
        equipment_id: eq3Id,
        action: "move_location",
        quantity: 6,
        from_event_id: ev1Id,
        from_location_id: loc1B,
        to_event_id: ev1Id,
        to_location_id: loc1C,
        performed_by: "Rafael Lima",
        notes: "Transferidos 6 cabos sobressalentes para o Backstage",
        created_at: iso(-3),
      },
      {
        id: randomUUID(),
        equipment_id: eq4Id,
        action: "allocate",
        quantity: 10,
        from_event_id: null,
        from_location_id: null,
        to_event_id: ev1Id,
        to_location_id: loc1C,
        performed_by: "Marina Costa",
        notes: "Distribuição de rádios para coordenação",
        created_at: iso(-8),
      },
    ],
  };
}

export class LocalFileRepository implements AlocaRepository {
  public readonly mode = "local" as const;
  private readonly filePath: string | null;
  private memoryStore: LocalStoreData | null = null;

  constructor(options?: { filePath?: string | null; seed?: boolean }) {
    this.filePath =
      options?.filePath === undefined
        ? path.join(process.cwd(), ".data", "aloca.json")
        : options.filePath;

    if (this.filePath === null) {
      this.memoryStore = options?.seed
        ? createInitialSeedData()
        : {
            equipments: [],
            events: [],
            event_locations: [],
            allocations: [],
            movement_logs: [],
          };
    }
  }

  private readStore(): LocalStoreData {
    if (this.filePath === null) {
      return this.memoryStore!;
    }

    if (!fs.existsSync(this.filePath)) {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const initial = createInitialSeedData();
      fs.writeFileSync(this.filePath, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }

    const raw = fs.readFileSync(this.filePath, "utf-8");
    return JSON.parse(raw) as LocalStoreData;
  }

  private writeStore(data: LocalStoreData): void {
    if (this.filePath === null) {
      this.memoryStore = data;
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), "utf-8");
  }

  // Equipments
  async listEquipments(): Promise<Equipment[]> {
    const store = this.readStore();
    return [...store.equipments].sort((a, b) => a.code.localeCompare(b.code));
  }

  async getEquipmentById(id: string): Promise<Equipment | null> {
    return this.readStore().equipments.find((e) => e.id === id) ?? null;
  }

  async getEquipmentByCode(code: string): Promise<Equipment | null> {
    const normalized = code.trim().toLowerCase();
    return (
      this.readStore().equipments.find(
        (e) => e.code.trim().toLowerCase() === normalized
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
    const index = store.equipments.findIndex((e) => e.id === id);
    if (index === -1) throw new Error("Equipamento não encontrado.");
    const updated: Equipment = {
      ...store.equipments[index],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    store.equipments[index] = updated;
    this.writeStore(store);
    return updated;
  }

  async deleteEquipment(id: string): Promise<void> {
    const store = this.readStore();
    store.equipments = store.equipments.filter((e) => e.id !== id);
    store.allocations = store.allocations.filter((a) => a.equipment_id !== id);
    store.movement_logs = store.movement_logs.filter((m) => m.equipment_id !== id);
    this.writeStore(store);
  }

  // Events
  async listEvents(): Promise<EventRecord[]> {
    const store = this.readStore();
    return [...store.events].sort(
      (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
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
    const event: EventRecord = {
      ...data,
      id: randomUUID(),
      created_at: now,
      updated_at: now,
    };
    store.events.push(event);
    this.writeStore(store);
    return event;
  }

  async updateEvent(
    id: string,
    patch: Partial<Omit<EventRecord, "id" | "created_at" | "updated_at">>
  ): Promise<EventRecord> {
    const store = this.readStore();
    const index = store.events.findIndex((e) => e.id === id);
    if (index === -1) throw new Error("Evento não encontrado.");
    const updated: EventRecord = {
      ...store.events[index],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    store.events[index] = updated;
    this.writeStore(store);
    return updated;
  }

  async deleteEvent(id: string): Promise<void> {
    const store = this.readStore();
    const locIds = new Set(
      store.event_locations.filter((l) => l.event_id === id).map((l) => l.id)
    );
    store.events = store.events.filter((e) => e.id !== id);
    store.event_locations = store.event_locations.filter((l) => l.event_id !== id);
    store.allocations = store.allocations.filter((a) => a.event_id !== id);
    store.movement_logs = store.movement_logs.map((m) => ({
      ...m,
      from_event_id: m.from_event_id === id ? null : m.from_event_id,
      to_event_id: m.to_event_id === id ? null : m.to_event_id,
      from_location_id:
        m.from_location_id && locIds.has(m.from_location_id)
          ? null
          : m.from_location_id,
      to_location_id:
        m.to_location_id && locIds.has(m.to_location_id) ? null : m.to_location_id,
    }));
    this.writeStore(store);
  }

  // Event Locations
  async listLocations(eventId?: string): Promise<EventLocation[]> {
    const store = this.readStore();
    const items = eventId
      ? store.event_locations.filter((l) => l.event_id === eventId)
      : store.event_locations;
    return [...items].sort((a, b) => a.name.localeCompare(b.name));
  }

  async getLocationById(id: string): Promise<EventLocation | null> {
    return this.readStore().event_locations.find((l) => l.id === id) ?? null;
  }

  async createLocation(
    data: Omit<EventLocation, "id" | "created_at">
  ): Promise<EventLocation> {
    const store = this.readStore();
    const location: EventLocation = {
      ...data,
      id: randomUUID(),
      created_at: new Date().toISOString(),
    };
    store.event_locations.push(location);
    this.writeStore(store);
    return location;
  }

  async updateLocation(
    id: string,
    patch: Partial<Omit<EventLocation, "id" | "event_id" | "created_at">>
  ): Promise<EventLocation> {
    const store = this.readStore();
    const index = store.event_locations.findIndex((l) => l.id === id);
    if (index === -1) throw new Error("Local não encontrado.");
    const updated: EventLocation = {
      ...store.event_locations[index],
      ...patch,
    };
    store.event_locations[index] = updated;
    this.writeStore(store);
    return updated;
  }

  async deleteLocation(id: string): Promise<void> {
    const store = this.readStore();
    store.event_locations = store.event_locations.filter((l) => l.id !== id);
    store.movement_logs = store.movement_logs.map((m) => ({
      ...m,
      from_location_id: m.from_location_id === id ? null : m.from_location_id,
      to_location_id: m.to_location_id === id ? null : m.to_location_id,
    }));
    this.writeStore(store);
  }

  // Allocations
  async listAllocations(filters?: {
    eventId?: string;
    equipmentId?: string;
    status?: "allocated" | "returned";
  }): Promise<Allocation[]> {
    let items = [...this.readStore().allocations];
    if (filters?.eventId) {
      items = items.filter((a) => a.event_id === filters.eventId);
    }
    if (filters?.equipmentId) {
      items = items.filter((a) => a.equipment_id === filters.equipmentId);
    }
    if (filters?.status) {
      items = items.filter((a) => a.status === filters.status);
    }
    return items.sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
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
    const allocation: Allocation = {
      ...data,
      id: randomUUID(),
      allocated_at: now,
      updated_at: now,
    };
    store.allocations.push(allocation);
    this.writeStore(store);
    return allocation;
  }

  async updateAllocation(
    id: string,
    patch: Partial<Omit<Allocation, "id" | "allocated_at" | "updated_at">>
  ): Promise<Allocation> {
    const store = this.readStore();
    const index = store.allocations.findIndex((a) => a.id === id);
    if (index === -1) throw new Error("Alocação não encontrada.");
    const updated: Allocation = {
      ...store.allocations[index],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    store.allocations[index] = updated;
    this.writeStore(store);
    return updated;
  }

  async deleteAllocation(id: string): Promise<void> {
    const store = this.readStore();
    store.allocations = store.allocations.filter((a) => a.id !== id);
    this.writeStore(store);
  }

  // Movement Logs
  async listMovementLogs(filters?: {
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<MovementLog[]> {
    let items = [...this.readStore().movement_logs];
    if (filters?.equipmentId) {
      items = items.filter((m) => m.equipment_id === filters.equipmentId);
    }
    if (filters?.eventId) {
      items = items.filter(
        (m) => m.from_event_id === filters.eventId || m.to_event_id === filters.eventId
      );
    }
    items.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    if (filters?.limit && filters.limit > 0) {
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
