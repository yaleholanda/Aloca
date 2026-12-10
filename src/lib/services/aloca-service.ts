import { APP_VERSION } from "@/lib/format";
import type { AlocaRepository } from "@/lib/repositories/types";
import type {
  Allocation,
  AllocationPosition,
  DashboardData,
  EnrichedAllocation,
  EnrichedMovementLog,
  Equipment,
  EquipmentStatus,
  EquipmentWithAvailability,
  EventDetail,
  EventLocation,
  EventRecord,
  EventStatus,
  EventSummary,
  TrackingType,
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
  constructor(private readonly repo: AlocaRepository) {}

  get storageMode(): "supabase" | "local" {
    return this.repo.mode;
  }

  // ---------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------
  async getDashboard(): Promise<DashboardData> {
    const [equipments, events, locations, activeAllocations, recentLogs] =
      await Promise.all([
        this.repo.listEquipments(),
        this.repo.listEvents(),
        this.repo.listLocations(),
        this.repo.listAllocations({ status: "allocated" }),
        this.repo.listMovementLogs({ limit: 12 }),
      ]);

    const allLogs = await this.repo.listMovementLogs();

    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));

    const totalUnits = equipments
      .filter((e) => e.status !== "retired")
      .reduce((acc, e) => acc + e.total_quantity, 0);
    const allocatedUnits = activeAllocations.reduce(
      (acc, a) => acc + a.quantity,
      0
    );
    const availableUnits = equipments
      .filter((e) => e.status === "available")
      .reduce((acc, e) => {
        const alloc = activeAllocations
          .filter((a) => a.equipment_id === e.id)
          .reduce((sum, a) => sum + a.quantity, 0);
        return acc + Math.max(0, e.total_quantity - alloc);
      }, 0);

    const summaries: EventSummary[] = events
      .filter((e) => e.status === "active" || e.status === "planned")
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return (
          new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
        );
      })
      .map((event) => {
        const evLocations = locations.filter((l) => l.event_id === event.id);
        const evAllocs = activeAllocations.filter((a) => a.event_id === event.id);
        const uniqueEquipmentIds = new Set(evAllocs.map((a) => a.equipment_id));
        return {
          ...event,
          locations_count: evLocations.length,
          allocated_items_count: uniqueEquipmentIds.size,
          allocated_units_count: evAllocs.reduce((sum, a) => sum + a.quantity, 0),
        };
      });

    const enrichedRecentLogs = this.enrichLogs(
      recentLogs,
      equipmentMap,
      eventMap,
      locationMap
    );

    return {
      storage_mode: this.repo.mode,
      app_version: APP_VERSION,
      kpis: {
        total_equipment_records: equipments.length,
        total_units: totalUnits,
        allocated_units: allocatedUnits,
        available_units: availableUnits,
        maintenance_records: equipments.filter((e) => e.status === "maintenance")
          .length,
        active_events: events.filter((e) => e.status === "active").length,
        planned_events: events.filter((e) => e.status === "planned").length,
        total_movements: allLogs.length,
      },
      active_and_upcoming_events: summaries,
      recent_movements: enrichedRecentLogs,
    };
  }

  // ---------------------------------------------------------------------------
  // Equipments
  // ---------------------------------------------------------------------------
  async listEquipmentsWithAvailability(): Promise<EquipmentWithAvailability[]> {
    const [equipments, activeAllocations, events, locations] = await Promise.all([
      this.repo.listEquipments(),
      this.repo.listAllocations({ status: "allocated" }),
      this.repo.listEvents(),
      this.repo.listLocations(),
    ]);

    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));

    return equipments.map((equipment) => {
      const eqAllocs = activeAllocations.filter(
        (a) => a.equipment_id === equipment.id
      );
      const allocatedQty = eqAllocs.reduce((sum, a) => sum + a.quantity, 0);
      const availableQty =
        equipment.status === "available"
          ? Math.max(0, equipment.total_quantity - allocatedQty)
          : 0;

      const positions: AllocationPosition[] = eqAllocs.map((a) => {
        const ev = eventMap.get(a.event_id);
        const loc = locationMap.get(a.current_location_id);
        return {
          allocation_id: a.id,
          event_id: a.event_id,
          event_name: ev?.name ?? "Evento removido",
          event_status: ev?.status ?? "planned",
          location_id: a.current_location_id,
          location_name: loc?.name ?? "Local não informado",
          quantity: a.quantity,
          allocated_at: a.allocated_at,
        };
      });

      return {
        ...equipment,
        allocated_quantity: allocatedQty,
        available_quantity: availableQty,
        active_positions: positions,
      };
    });
  }

  async getEquipmentDetail(id: string): Promise<{
    equipment: EquipmentWithAvailability;
    movements: EnrichedMovementLog[];
  }> {
    const all = await this.listEquipmentsWithAvailability();
    const equipment = all.find((e) => e.id === id);
    if (!equipment) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }

    const [logs, events, locations] = await Promise.all([
      this.repo.listMovementLogs({ equipmentId: id }),
      this.repo.listEvents(),
      this.repo.listLocations(),
    ]);

    const equipmentMap = new Map([[equipment.id, equipment]]);
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));

    return {
      equipment,
      movements: this.enrichLogs(logs, equipmentMap, eventMap, locationMap),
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
    base_location: string;
    notes?: string | null;
  }): Promise<Equipment> {
    const existing = await this.repo.getEquipmentByCode(input.code);
    if (existing) {
      throw new DomainError(
        `Já existe um equipamento cadastrado com o código "${input.code}".`,
        409
      );
    }

    const quantity = input.tracking_type === "unique" ? 1 : input.total_quantity;

    return this.repo.createEquipment({
      code: input.code.trim().toUpperCase(),
      name: input.name.trim(),
      category: input.category.trim(),
      tracking_type: input.tracking_type,
      serial_number:
        input.tracking_type === "unique"
          ? input.serial_number?.trim() || null
          : null,
      total_quantity: quantity,
      status: input.status,
      brand: input.brand?.trim() || null,
      model: input.model?.trim() || null,
      base_location: input.base_location.trim() || "Depósito Central",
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
      base_location?: string;
      notes?: string | null;
      performed_by?: string;
    }
  ): Promise<Equipment> {
    const current = await this.repo.getEquipmentById(id);
    if (!current) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }

    if (
      patch.code &&
      patch.code.trim().toLowerCase() !== current.code.trim().toLowerCase()
    ) {
      const dup = await this.repo.getEquipmentByCode(patch.code);
      if (dup && dup.id !== id) {
        throw new DomainError(
          `Já existe outro equipamento com o código "${patch.code}".`,
          409
        );
      }
    }

    const activeAllocs = await this.repo.listAllocations({
      equipmentId: id,
      status: "allocated",
    });
    const allocatedQty = activeAllocs.reduce((sum, a) => sum + a.quantity, 0);

    const nextTrackingType = patch.tracking_type ?? current.tracking_type;
    const nextQty =
      nextTrackingType === "unique"
        ? 1
        : (patch.total_quantity ?? current.total_quantity);

    if (nextQty < allocatedQty) {
      throw new DomainError(
        `Não é possível reduzir a quantidade para ${nextQty}: existem ${allocatedQty} unidade(s) atualmente alocada(s) em eventos.`,
        409
      );
    }

    if (
      patch.status &&
      patch.status !== "available" &&
      patch.status !== current.status &&
      allocatedQty > 0
    ) {
      throw new DomainError(
        `Não é possível alterar o status para "${patch.status}" enquanto houver ${allocatedQty} unidade(s) alocada(s) em eventos. Devolva-as primeiro.`,
        409
      );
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
      base_location: patch.base_location?.trim() ?? current.base_location,
      notes:
        patch.notes !== undefined
          ? patch.notes?.trim() || null
          : current.notes,
    });

    if (patch.status && patch.status !== current.status) {
      await this.repo.createMovementLog({
        equipment_id: id,
        action: "status_change",
        quantity: updated.total_quantity,
        from_event_id: null,
        from_location_id: null,
        to_event_id: null,
        to_location_id: null,
        performed_by: patch.performed_by?.trim() || "Operador",
        notes: `Status alterado de "${current.status}" para "${patch.status}"`,
      });
    }

    return updated;
  }

  async deleteEquipment(id: string): Promise<void> {
    const current = await this.repo.getEquipmentById(id);
    if (!current) {
      throw new DomainError("Equipamento não encontrado.", 404);
    }
    const activeAllocs = await this.repo.listAllocations({
      equipmentId: id,
      status: "allocated",
    });
    if (activeAllocs.length > 0) {
      throw new DomainError(
        "Não é possível excluir um equipamento que ainda está alocado em um evento. Devolva-o antes.",
        409
      );
    }
    await this.repo.deleteEquipment(id);
  }

  // ---------------------------------------------------------------------------
  // Events & Event Locations
  // ---------------------------------------------------------------------------
  async listEventSummaries(): Promise<EventSummary[]> {
    const [events, locations, activeAllocations] = await Promise.all([
      this.repo.listEvents(),
      this.repo.listLocations(),
      this.repo.listAllocations({ status: "allocated" }),
    ]);

    return events.map((event) => {
      const evLocations = locations.filter((l) => l.event_id === event.id);
      const evAllocs = activeAllocations.filter((a) => a.event_id === event.id);
      const uniqueEqIds = new Set(evAllocs.map((a) => a.equipment_id));
      return {
        ...event,
        locations_count: evLocations.length,
        allocated_items_count: uniqueEqIds.size,
        allocated_units_count: evAllocs.reduce((sum, a) => sum + a.quantity, 0),
      };
    });
  }

  async getEventDetail(id: string): Promise<EventDetail> {
    const event = await this.repo.getEventById(id);
    if (!event) {
      throw new DomainError("Evento não encontrado.", 404);
    }

    const [locations, allocations, equipments, allEvents, allLocations, logs] =
      await Promise.all([
        this.repo.listLocations(id),
        this.repo.listAllocations({ eventId: id, status: "allocated" }),
        this.repo.listEquipments(),
        this.repo.listEvents(),
        this.repo.listLocations(),
        this.repo.listMovementLogs({ eventId: id }),
      ]);

    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(allEvents.map((e) => [e.id, e]));
    const locationMap = new Map(allLocations.map((l) => [l.id, l]));

    const enrichedAllocations: EnrichedAllocation[] = allocations
      .map((allocation) => {
        const equipment = equipmentMap.get(allocation.equipment_id);
        const location = locationMap.get(allocation.current_location_id);
        if (!equipment || !location) return null;
        return {
          ...allocation,
          equipment,
          event,
          location,
        };
      })
      .filter((item): item is EnrichedAllocation => item !== null);

    return {
      ...event,
      locations,
      allocations: enrichedAllocations,
      movements: this.enrichLogs(logs, equipmentMap, eventMap, locationMap),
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
    }>;
  }): Promise<EventDetail> {
    if (
      new Date(input.end_date).getTime() < new Date(input.start_date).getTime()
    ) {
      throw new DomainError(
        "A data de término não pode ser anterior à data de início."
      );
    }

    const event = await this.repo.createEvent({
      name: input.name.trim(),
      client_name: input.client_name?.trim() || null,
      venue_name: input.venue_name.trim(),
      start_date: new Date(input.start_date).toISOString(),
      end_date: new Date(input.end_date).toISOString(),
      status: input.status,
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
            },
          ];

    const seen = new Set<string>();
    for (const loc of locationsToCreate) {
      const normalized = loc.name.trim().toLowerCase();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      await this.repo.createLocation({
        event_id: event.id,
        name: loc.name.trim(),
        description: loc.description?.trim() || null,
        responsible_person: loc.responsible_person?.trim() || null,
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
    const current = await this.repo.getEventById(id);
    if (!current) {
      throw new DomainError("Evento não encontrado.", 404);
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
      (patch.status === "completed" || patch.status === "cancelled") &&
      patch.status !== current.status
    ) {
      const activeAllocs = await this.repo.listAllocations({
        eventId: id,
        status: "allocated",
      });
      if (activeAllocs.length > 0) {
        const totalUnits = activeAllocs.reduce((sum, a) => sum + a.quantity, 0);
        throw new DomainError(
          `Este evento ainda possui ${totalUnits} unidade(s) alocada(s). Devolva os equipamentos ao depósito ou transfira para outro evento antes de encerrar.`,
          409
        );
      }
    }

    return this.repo.updateEvent(id, {
      name: patch.name?.trim() ?? current.name,
      client_name:
        patch.client_name !== undefined
          ? patch.client_name?.trim() || null
          : current.client_name,
      venue_name: patch.venue_name?.trim() ?? current.venue_name,
      start_date: startDate,
      end_date: endDate,
      status: patch.status ?? current.status,
      notes:
        patch.notes !== undefined
          ? patch.notes?.trim() || null
          : current.notes,
    });
  }

  async deleteEvent(id: string): Promise<void> {
    const current = await this.repo.getEventById(id);
    if (!current) {
      throw new DomainError("Evento não encontrado.", 404);
    }
    const activeAllocs = await this.repo.listAllocations({
      eventId: id,
      status: "allocated",
    });
    if (activeAllocs.length > 0) {
      throw new DomainError(
        "Não é possível excluir um evento com equipamentos ainda alocados. Devolva ou transfira os itens antes.",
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
    }
  ): Promise<EventLocation> {
    const event = await this.repo.getEventById(eventId);
    if (!event) {
      throw new DomainError("Evento não encontrado.", 404);
    }

    const existing = await this.repo.listLocations(eventId);
    const dup = existing.find(
      (l) => l.name.trim().toLowerCase() === input.name.trim().toLowerCase()
    );
    if (dup) {
      throw new DomainError(
        `Já existe um local chamado "${input.name.trim()}" neste evento.`,
        409
      );
    }

    return this.repo.createLocation({
      event_id: eventId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      responsible_person: input.responsible_person?.trim() || null,
    });
  }

  async updateEventLocation(
    eventId: string,
    locationId: string,
    patch: {
      name?: string;
      description?: string | null;
      responsible_person?: string | null;
    }
  ): Promise<EventLocation> {
    const loc = await this.repo.getLocationById(locationId);
    if (!loc || loc.event_id !== eventId) {
      throw new DomainError("Local não encontrado neste evento.", 404);
    }

    if (
      patch.name &&
      patch.name.trim().toLowerCase() !== loc.name.trim().toLowerCase()
    ) {
      const existing = await this.repo.listLocations(eventId);
      const dup = existing.find(
        (l) =>
          l.id !== locationId &&
          l.name.trim().toLowerCase() === patch.name!.trim().toLowerCase()
      );
      if (dup) {
        throw new DomainError(
          `Já existe outro local chamado "${patch.name.trim()}" neste evento.`,
          409
        );
      }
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
    });
  }

  async deleteEventLocation(eventId: string, locationId: string): Promise<void> {
    const loc = await this.repo.getLocationById(locationId);
    if (!loc || loc.event_id !== eventId) {
      throw new DomainError("Local não encontrado neste evento.", 404);
    }

    const activeAllocs = await this.repo.listAllocations({
      eventId,
      status: "allocated",
    });
    const inLocation = activeAllocs.filter(
      (a) => a.current_location_id === locationId
    );
    if (inLocation.length > 0) {
      throw new DomainError(
        "Não é possível excluir um local que possui equipamentos alocados no momento. Movimente os itens para outro local antes.",
        409
      );
    }

    await this.repo.deleteLocation(locationId);
  }

  // ---------------------------------------------------------------------------
  // Allocations & Movements (Core Domain Logic)
  // ---------------------------------------------------------------------------
  async allocateEquipment(input: {
    equipment_id: string;
    event_id: string;
    location_id: string;
    quantity: number;
    performed_by: string;
    notes?: string | null;
  }): Promise<Allocation> {
    const [equipment, event, location] = await Promise.all([
      this.repo.getEquipmentById(input.equipment_id),
      this.repo.getEventById(input.event_id),
      this.repo.getLocationById(input.location_id),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);
    if (!event) throw new DomainError("Evento não encontrado.", 404);
    if (!location || location.event_id !== event.id) {
      throw new DomainError(
        "Local selecionado não pertence ao evento informado.",
        400
      );
    }

    if (equipment.status !== "available") {
      throw new DomainError(
        `Equipamento "${equipment.code} - ${equipment.name}" está em status "${equipment.status}" e não pode ser alocado.`,
        409
      );
    }

    if (event.status === "completed" || event.status === "cancelled") {
      throw new DomainError(
        "Não é possível alocar equipamentos em eventos concluídos ou cancelados.",
        409
      );
    }

    const qty = equipment.tracking_type === "unique" ? 1 : input.quantity;
    if (qty < 1) {
      throw new DomainError("A quantidade deve ser pelo menos 1.");
    }

    const activeAllocs = await this.repo.listAllocations({
      equipmentId: equipment.id,
      status: "allocated",
    });
    const alreadyAllocated = activeAllocs.reduce((sum, a) => sum + a.quantity, 0);
    const availableQty = equipment.total_quantity - alreadyAllocated;

    if (qty > availableQty) {
      if (equipment.tracking_type === "unique" && activeAllocs.length > 0) {
        const currentAlloc = activeAllocs[0];
        const [curEvent, curLoc] = await Promise.all([
          this.repo.getEventById(currentAlloc.event_id),
          this.repo.getLocationById(currentAlloc.current_location_id),
        ]);
        throw new DomainError(
          `Equipamento "${equipment.code}" já está alocado em "${curEvent?.name ?? "outro evento"}" (${curLoc?.name ?? "local atual"}). Use "Transferir entre Eventos" ou devolva-o primeiro.`,
          409
        );
      }
      throw new DomainError(
        `Estoque insuficiente para "${equipment.code}". Disponível: ${availableQty}, solicitado: ${qty}.`,
        409
      );
    }

    // Merge if same equipment already has an active allocation at exact same event+location
    const existingSameSpot = activeAllocs.find(
      (a) =>
        a.event_id === event.id && a.current_location_id === location.id
    );

    let result: Allocation;
    if (existingSameSpot) {
      result = await this.repo.updateAllocation(existingSameSpot.id, {
        quantity: existingSameSpot.quantity + qty,
        assigned_by: input.performed_by.trim() || existingSameSpot.assigned_by,
        notes: input.notes?.trim() || existingSameSpot.notes,
      });
    } else {
      result = await this.repo.createAllocation({
        equipment_id: equipment.id,
        event_id: event.id,
        current_location_id: location.id,
        quantity: qty,
        status: "allocated",
        assigned_by: input.performed_by.trim() || "Operador",
        notes: input.notes?.trim() || null,
        returned_at: null,
      });
    }

    await this.repo.createMovementLog({
      equipment_id: equipment.id,
      action: "allocate",
      quantity: qty,
      from_event_id: null,
      from_location_id: null,
      to_event_id: event.id,
      to_location_id: location.id,
      performed_by: input.performed_by.trim() || "Operador",
      notes: input.notes?.trim() || null,
    });

    return result;
  }

  /**
   * Moves an equipment (full or partial quantity for bulk lots) to another location
   * within the SAME event, preserving full movement history.
   */
  async moveAllocationLocation(
    allocationId: string,
    input: {
      to_location_id: string;
      quantity?: number;
      performed_by: string;
      notes?: string | null;
    }
  ): Promise<Allocation> {
    const allocation = await this.repo.getAllocationById(allocationId);
    if (!allocation || allocation.status !== "allocated") {
      throw new DomainError("Alocação ativa não encontrada.", 404);
    }

    const [equipment, destLocation] = await Promise.all([
      this.repo.getEquipmentById(allocation.equipment_id),
      this.repo.getLocationById(input.to_location_id),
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
        "O equipamento já se encontra neste local.",
        400
      );
    }

    const moveQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);

    if (moveQty < 1 || moveQty > allocation.quantity) {
      throw new DomainError(
        `Quantidade inválida para movimentação. Disponível neste local: ${allocation.quantity}.`,
        400
      );
    }

    const eventAllocs = await this.repo.listAllocations({
      eventId: allocation.event_id,
      equipmentId: allocation.equipment_id,
      status: "allocated",
    });
    const existingDest = eventAllocs.find(
      (a) => a.current_location_id === destLocation.id
    );

    const fromLocationId = allocation.current_location_id;
    let targetAllocation: Allocation;

    if (moveQty === allocation.quantity) {
      // Full move
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + moveQty,
          assigned_by: input.performed_by.trim() || existingDest.assigned_by,
          notes: input.notes?.trim() || existingDest.notes,
        });
        await this.repo.deleteAllocation(allocation.id);
      } else {
        targetAllocation = await this.repo.updateAllocation(allocation.id, {
          current_location_id: destLocation.id,
          assigned_by: input.performed_by.trim() || allocation.assigned_by,
          notes: input.notes?.trim() || allocation.notes,
        });
      }
    } else {
      // Partial move (split bulk lot across multiple locations in same event)
      await this.repo.updateAllocation(allocation.id, {
        quantity: allocation.quantity - moveQty,
      });

      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + moveQty,
          assigned_by: input.performed_by.trim() || existingDest.assigned_by,
          notes: input.notes?.trim() || existingDest.notes,
        });
      } else {
        targetAllocation = await this.repo.createAllocation({
          equipment_id: allocation.equipment_id,
          event_id: allocation.event_id,
          current_location_id: destLocation.id,
          quantity: moveQty,
          status: "allocated",
          assigned_by: input.performed_by.trim() || "Operador",
          notes: input.notes?.trim() || null,
          returned_at: null,
        });
      }
    }

    await this.repo.createMovementLog({
      equipment_id: allocation.equipment_id,
      action: "move_location",
      quantity: moveQty,
      from_event_id: allocation.event_id,
      from_location_id: fromLocationId,
      to_event_id: allocation.event_id,
      to_location_id: destLocation.id,
      performed_by: input.performed_by.trim() || "Operador",
      notes: input.notes?.trim() || null,
    });

    return targetAllocation;
  }

  /**
   * Transfers an equipment (full or partial quantity for bulk lots) directly from one
   * event to another event and destination location.
   */
  async transferAllocationToEvent(
    allocationId: string,
    input: {
      to_event_id: string;
      to_location_id: string;
      quantity?: number;
      performed_by: string;
      notes?: string | null;
    }
  ): Promise<Allocation> {
    const allocation = await this.repo.getAllocationById(allocationId);
    if (!allocation || allocation.status !== "allocated") {
      throw new DomainError("Alocação ativa não encontrada.", 404);
    }

    if (input.to_event_id === allocation.event_id) {
      throw new DomainError(
        "Para mover dentro do mesmo evento, use a ação de troca de local.",
        400
      );
    }

    const [equipment, destEvent, destLocation] = await Promise.all([
      this.repo.getEquipmentById(allocation.equipment_id),
      this.repo.getEventById(input.to_event_id),
      this.repo.getLocationById(input.to_location_id),
    ]);

    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);
    if (!destEvent) throw new DomainError("Evento de destino não encontrado.", 404);
    if (destEvent.status === "completed" || destEvent.status === "cancelled") {
      throw new DomainError(
        "Não é possível transferir equipamentos para eventos concluídos ou cancelados.",
        409
      );
    }
    if (!destLocation || destLocation.event_id !== destEvent.id) {
      throw new DomainError(
        "Local de destino não pertence ao evento selecionado.",
        400
      );
    }

    const transferQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);

    if (transferQty < 1 || transferQty > allocation.quantity) {
      throw new DomainError(
        `Quantidade inválida para transferência. Disponível nesta alocação: ${allocation.quantity}.`,
        400
      );
    }

    const destEventAllocs = await this.repo.listAllocations({
      eventId: destEvent.id,
      equipmentId: allocation.equipment_id,
      status: "allocated",
    });
    const existingDest = destEventAllocs.find(
      (a) => a.current_location_id === destLocation.id
    );

    const fromEventId = allocation.event_id;
    const fromLocationId = allocation.current_location_id;
    let targetAllocation: Allocation;

    if (transferQty === allocation.quantity) {
      if (existingDest) {
        targetAllocation = await this.repo.updateAllocation(existingDest.id, {
          quantity: existingDest.quantity + transferQty,
          assigned_by: input.performed_by.trim() || existingDest.assigned_by,
          notes: input.notes?.trim() || existingDest.notes,
        });
        await this.repo.deleteAllocation(allocation.id);
      } else {
        targetAllocation = await this.repo.updateAllocation(allocation.id, {
          event_id: destEvent.id,
          current_location_id: destLocation.id,
          assigned_by: input.performed_by.trim() || allocation.assigned_by,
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
          assigned_by: input.performed_by.trim() || existingDest.assigned_by,
          notes: input.notes?.trim() || existingDest.notes,
        });
      } else {
        targetAllocation = await this.repo.createAllocation({
          equipment_id: allocation.equipment_id,
          event_id: destEvent.id,
          current_location_id: destLocation.id,
          quantity: transferQty,
          status: "allocated",
          assigned_by: input.performed_by.trim() || "Operador",
          notes: input.notes?.trim() || null,
          returned_at: null,
        });
      }
    }

    await this.repo.createMovementLog({
      equipment_id: allocation.equipment_id,
      action: "transfer_event",
      quantity: transferQty,
      from_event_id: fromEventId,
      from_location_id: fromLocationId,
      to_event_id: destEvent.id,
      to_location_id: destLocation.id,
      performed_by: input.performed_by.trim() || "Operador",
      notes: input.notes?.trim() || null,
    });

    return targetAllocation;
  }

  /**
   * Returns equipment (full or partial quantity for bulk lots) back to base inventory.
   */
  async returnAllocation(
    allocationId: string,
    input: {
      quantity?: number;
      performed_by: string;
      notes?: string | null;
    }
  ): Promise<{ returned_quantity: number; remaining_quantity: number }> {
    const allocation = await this.repo.getAllocationById(allocationId);
    if (!allocation || allocation.status !== "allocated") {
      throw new DomainError("Alocação ativa não encontrada.", 404);
    }

    const equipment = await this.repo.getEquipmentById(allocation.equipment_id);
    if (!equipment) throw new DomainError("Equipamento não encontrado.", 404);

    const returnQty =
      equipment.tracking_type === "unique"
        ? 1
        : (input.quantity ?? allocation.quantity);

    if (returnQty < 1 || returnQty > allocation.quantity) {
      throw new DomainError(
        `Quantidade inválida para devolução. Alocado neste local: ${allocation.quantity}.`,
        400
      );
    }

    const remainingQty = allocation.quantity - returnQty;

    if (remainingQty === 0) {
      await this.repo.updateAllocation(allocation.id, {
        status: "returned",
        returned_at: new Date().toISOString(),
      });
    } else {
      await this.repo.updateAllocation(allocation.id, {
        quantity: remainingQty,
      });
    }

    await this.repo.createMovementLog({
      equipment_id: allocation.equipment_id,
      action: "return",
      quantity: returnQty,
      from_event_id: allocation.event_id,
      from_location_id: allocation.current_location_id,
      to_event_id: null,
      to_location_id: null,
      performed_by: input.performed_by.trim() || "Operador",
      notes: input.notes?.trim() || null,
    });

    return {
      returned_quantity: returnQty,
      remaining_quantity: remainingQty,
    };
  }

  // ---------------------------------------------------------------------------
  // Movement Logs (Audit Trail)
  // ---------------------------------------------------------------------------
  async listMovementLogs(filters?: {
    equipmentId?: string;
    eventId?: string;
    limit?: number;
  }): Promise<EnrichedMovementLog[]> {
    const [logs, equipments, events, locations] = await Promise.all([
      this.repo.listMovementLogs(filters),
      this.repo.listEquipments(),
      this.repo.listEvents(),
      this.repo.listLocations(),
    ]);

    const equipmentMap = new Map(equipments.map((e) => [e.id, e]));
    const eventMap = new Map(events.map((e) => [e.id, e]));
    const locationMap = new Map(locations.map((l) => [l.id, l]));

    return this.enrichLogs(logs, equipmentMap, eventMap, locationMap);
  }

  private enrichLogs(
    logs: Awaited<ReturnType<AlocaRepository["listMovementLogs"]>>,
    equipmentMap: Map<string, Equipment>,
    eventMap: Map<string, EventRecord>,
    locationMap: Map<string, EventLocation>
  ): EnrichedMovementLog[] {
    return logs.map((log) => {
      const eq = equipmentMap.get(log.equipment_id);
      const fromEv = log.from_event_id ? eventMap.get(log.from_event_id) : null;
      const fromLoc = log.from_location_id
        ? locationMap.get(log.from_location_id)
        : null;
      const toEv = log.to_event_id ? eventMap.get(log.to_event_id) : null;
      const toLoc = log.to_location_id
        ? locationMap.get(log.to_location_id)
        : null;

      return {
        ...log,
        equipment_code: eq?.code ?? "—",
        equipment_name: eq?.name ?? "Equipamento removido",
        equipment_tracking_type: eq?.tracking_type ?? "unique",
        from_event_name: fromEv?.name ?? null,
        from_location_name: fromLoc?.name ?? null,
        to_event_name: toEv?.name ?? null,
        to_location_name: toLoc?.name ?? null,
      };
    });
  }
}
