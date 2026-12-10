import { describe, expect, it } from "vitest";
import { LocalFileRepository } from "@/lib/repositories/local-repository";
import { AlocaService, DomainError } from "@/lib/services/aloca-service";

function createTestService() {
  const repo = new LocalFileRepository({ filePath: null, seed: false });
  return new AlocaService(repo);
}

describe("AlocaService - Regras de Negócio", () => {
  it("cadastra equipamento único e impede alocação duplicada simultânea", async () => {
    const service = createTestService();

    const mesa = await service.createEquipment({
      code: "AUD-010",
      name: "Mesa Yamaha CL5",
      category: "Áudio",
      tracking_type: "unique",
      serial_number: "CL5-999",
      total_quantity: 1,
      status: "available",
      base_location: "Galpão A",
    });

    const ev1 = await service.createEvent({
      name: "Festival A",
      venue_name: "Arena Sul",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-12T22:00:00Z",
      status: "active",
      initial_locations: [{ name: "Check-in" }, { name: "Palco Principal" }],
    });

    const ev2 = await service.createEvent({
      name: "Festival B",
      venue_name: "Arena Norte",
      start_date: "2026-12-11T08:00:00Z",
      end_date: "2026-12-13T22:00:00Z",
      status: "planned",
      initial_locations: [{ name: "Doca" }],
    });

    const checkin = ev1.locations.find((l) => l.name === "Check-in")!;
    const doca = ev2.locations[0];

    await service.allocateEquipment({
      equipment_id: mesa.id,
      event_id: ev1.id,
      location_id: checkin.id,
      quantity: 1,
      performed_by: "Marina",
    });

    await expect(
      service.allocateEquipment({
        equipment_id: mesa.id,
        event_id: ev2.id,
        location_id: doca.id,
        quantity: 1,
        performed_by: "Carlos",
      })
    ).rejects.toThrow(DomainError);
  });

  it("rastreia equipamento único passando por vários locais dentro do mesmo evento", async () => {
    const service = createTestService();

    const eq = await service.createEquipment({
      code: "VID-001",
      name: "Switcher ATEM Mini Extreme",
      category: "Vídeo / LED",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
      base_location: "Sala Vídeo",
    });

    const ev = await service.createEvent({
      name: "Summit Tech",
      venue_name: "Expo Center",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T20:00:00Z",
      status: "active",
      initial_locations: [
        { name: "Doca" },
        { name: "Palco A" },
        { name: "Sala VIP" },
      ],
    });

    const doca = ev.locations.find((l) => l.name === "Doca")!;
    const palcoA = ev.locations.find((l) => l.name === "Palco A")!;
    const vip = ev.locations.find((l) => l.name === "Sala VIP")!;

    const alloc = await service.allocateEquipment({
      equipment_id: eq.id,
      event_id: ev.id,
      location_id: doca.id,
      quantity: 1,
      performed_by: "Operador 1",
    });

    await service.moveAllocationLocation(alloc.id, {
      to_location_id: palcoA.id,
      performed_by: "Técnico Vídeo",
      notes: "Montagem da plenária",
    });

    await service.moveAllocationLocation(alloc.id, {
      to_location_id: vip.id,
      performed_by: "Técnico Vídeo",
      notes: "Transmissão da entrevista VIP",
    });

    const detail = await service.getEquipmentDetail(eq.id);
    expect(detail.equipment.active_positions).toHaveLength(1);
    expect(detail.equipment.active_positions[0].location_name).toBe("Sala VIP");
    expect(detail.movements).toHaveLength(3);
    expect(detail.movements.map((m) => m.action)).toContain("move_location");
  });

  it("divide e consolida equipamentos em lote entre múltiplos locais do mesmo evento e transfere entre eventos", async () => {
    const service = createTestService();

    const cabos = await service.createEquipment({
      code: "CAB-XLR",
      name: "Cabo XLR 10m",
      category: "Cabos / Acessórios",
      tracking_type: "bulk",
      total_quantity: 20,
      status: "available",
      base_location: "Baú Cabos",
    });

    const ev1 = await service.createEvent({
      name: "Show A",
      venue_name: "Parque",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T20:00:00Z",
      status: "active",
      initial_locations: [{ name: "Check-in" }, { name: "Palco" }],
    });

    const ev2 = await service.createEvent({
      name: "Show B",
      venue_name: "Teatro",
      start_date: "2026-12-12T08:00:00Z",
      end_date: "2026-12-13T20:00:00Z",
      status: "planned",
      initial_locations: [{ name: "Backstage" }],
    });

    const checkin = ev1.locations.find((l) => l.name === "Check-in")!;
    const palco = ev1.locations.find((l) => l.name === "Palco")!;
    const backstageEv2 = ev2.locations[0];

    // Aloca 15 de 20 no Check-in do Evento 1
    const allocCheckin = await service.allocateEquipment({
      equipment_id: cabos.id,
      event_id: ev1.id,
      location_id: checkin.id,
      quantity: 15,
      performed_by: "Marina",
    });

    // Move 9 cabos do Check-in para o Palco (fica 6 no Check-in, 9 no Palco)
    const allocPalco = await service.moveAllocationLocation(allocCheckin.id, {
      to_location_id: palco.id,
      quantity: 9,
      performed_by: "Carlos",
    });

    let eqDetail = await service.getEquipmentDetail(cabos.id);
    expect(eqDetail.equipment.available_quantity).toBe(5);
    expect(eqDetail.equipment.allocated_quantity).toBe(15);
    expect(eqDetail.equipment.active_positions).toHaveLength(2);

    // Transfere 4 cabos diretamente do Palco (Evento 1) para Backstage (Evento 2)
    await service.transferAllocationToEvent(allocPalco.id, {
      to_event_id: ev2.id,
      to_location_id: backstageEv2.id,
      quantity: 4,
      performed_by: "Logística",
      notes: "Envio antecipado para Show B",
    });

    eqDetail = await service.getEquipmentDetail(cabos.id);
    expect(eqDetail.equipment.allocated_quantity).toBe(15);
    expect(eqDetail.equipment.active_positions).toHaveLength(3);

    // Devolve 5 cabos restantes do Palco (Evento 1) para a base
    const resReturn = await service.returnAllocation(allocPalco.id, {
      quantity: 5,
      performed_by: "Marina",
    });
    expect(resReturn.remaining_quantity).toBe(0);

    eqDetail = await service.getEquipmentDetail(cabos.id);
    expect(eqDetail.equipment.allocated_quantity).toBe(10);
    expect(eqDetail.equipment.available_quantity).toBe(10);
  });

  it("bloqueia encerramento de evento e exclusão de local enquanto houver equipamentos alocados", async () => {
    const service = createTestService();

    const eq = await service.createEquipment({
      code: "ILU-001",
      name: "Moving Head Beam 230",
      category: "Iluminação",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
      base_location: "Galpão Luz",
    });

    const ev = await service.createEvent({
      name: "Gala Anual",
      venue_name: "Clube Central",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-10T23:00:00Z",
      status: "active",
      initial_locations: [{ name: "Treliça Principal" }],
    });

    const loc = ev.locations[0];
    const alloc = await service.allocateEquipment({
      equipment_id: eq.id,
      event_id: ev.id,
      location_id: loc.id,
      quantity: 1,
      performed_by: "Luz",
    });

    await expect(
      service.deleteEventLocation(ev.id, loc.id)
    ).rejects.toThrow(DomainError);

    await expect(
      service.updateEvent(ev.id, { status: "completed" })
    ).rejects.toThrow(DomainError);

    // Após devolver o equipamento, permite concluir o evento
    await service.returnAllocation(alloc.id, { performed_by: "Luz" });
    const updated = await service.updateEvent(ev.id, { status: "completed" });
    expect(updated.status).toBe("completed");
  });
});
