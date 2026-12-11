import { describe, expect, it } from "vitest";
import { LocalFileRepository } from "@/lib/repositories/local-repository";
import { AlocaService, DomainError } from "@/lib/services/aloca-service";
import type { ActorContext, UserRole } from "@/types/domain";

async function setupMultiCompanyFixture() {
  const repo = new LocalFileRepository({ filePath: null, seed: false });

  const compA = await repo.createCompanyWithAdmin({
    name: "Empresa Alpha",
    document: "11.111.111/0001-11",
    adminUserId: "user-admin-a",
    adminEmail: "admin@alpha.com",
    adminFullName: "Admin Alpha",
  });

  const compB = await repo.createCompanyWithAdmin({
    name: "Empresa Beta",
    document: "22.222.222/0001-22",
    adminUserId: "user-admin-b",
    adminEmail: "admin@beta.com",
    adminFullName: "Admin Beta",
  });

  const actor = (companyId: string, role: UserRole): ActorContext => ({
    userId: `user-${role}-${companyId}`,
    email: `${role}@company.com`,
    fullName: `${role.toUpperCase()} User`,
    companyId,
    role,
  });

  return {
    repo,
    compA,
    compB,
    adminA: new AlocaService(repo, actor(compA.id, "admin")),
    supervisorA: new AlocaService(repo, actor(compA.id, "supervisor")),
    operatorA: new AlocaService(repo, actor(compA.id, "operator")),
    adminB: new AlocaService(repo, actor(compB.id, "admin")),
    supervisorB: new AlocaService(repo, actor(compB.id, "supervisor")),
  };
}

describe("Aloca v0.2.0 - Multi-Empresa, RBAC, Reservas, Empréstimos e Conferência", () => {
  it("isola estritamente inventário e eventos entre empresas diferentes", async () => {
    const { adminA, adminB } = await setupMultiCompanyFixture();

    await adminA.createEquipment({
      code: "AUD-001",
      name: "Mesa Yamaha TF5",
      category: "Áudio",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });

    await adminA.createEvent({
      name: "Festival Alpha",
      venue_name: "Arena Sul",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-12T22:00:00Z",
      status: "active",
    });

    // Empresa Beta não vê inventário nem eventos da Empresa Alpha
    expect(await adminB.listEquipmentsWithAvailability()).toHaveLength(0);
    expect(await adminB.listEventSummaries()).toHaveLength(0);

    // Empresa Beta pode inclusive usar o mesmo código AUD-001 em seu próprio estoque
    const eqB = await adminB.createEquipment({
      code: "AUD-001",
      name: "Mesa Behringer Wing",
      category: "Áudio",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });
    expect(eqB.code).toBe("AUD-001");
  });

  it("impõe a matriz RBAC: Operador só visualiza reservados/alocados e confere pós-evento", async () => {
    const { adminA, supervisorA, operatorA } = await setupMultiCompanyFixture();

    const eqLivre = await adminA.createEquipment({
      code: "LIVRE-01",
      name: "Microfone Shure SM58",
      category: "Áudio",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });

    const eqAlocado = await supervisorA.createEquipment({
      code: "PALCO-01",
      name: "Caixa JBL PRX915",
      category: "Áudio",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });

    const ev = await supervisorA.createEvent({
      name: "Congresso 2026",
      venue_name: "Centro Expo",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T22:00:00Z",
      status: "active",
      initial_locations: [{ name: "Check-in" }, { name: "Palco Principal" }],
    });

    const checkin = ev.locations.find((l) => l.name === "Check-in")!;
    const palco = ev.locations.find((l) => l.name === "Palco Principal")!;

    // Supervisor reserva e depois efetiva alocação
    const reserva = await supervisorA.allocateEquipment({
      equipment_id: eqAlocado.id,
      event_id: ev.id,
      location_id: checkin.id,
      quantity: 1,
      mode: "reserve",
    });
    expect(reserva.status).toBe("reserved");

    // Operador vê apenas o item reservado (não vê o item livre)
    const opListReserved = await operatorA.listEquipmentsWithAvailability();
    expect(opListReserved.map((e) => e.id)).toEqual([eqAlocado.id]);
    expect(eqLivre.id).not.toBe(eqAlocado.id);

    // Operador é bloqueado em todas as ações administrativas/gerenciais
    await expect(
      operatorA.createEquipment({
        code: "X-1",
        name: "Teste",
        category: "Áudio",
        tracking_type: "unique",
        total_quantity: 1,
        status: "available",
      })
    ).rejects.toThrow(DomainError);

    await expect(
      operatorA.confirmReservation(reserva.id, {})
    ).rejects.toThrow(DomainError);

    await expect(operatorA.deleteEvent(ev.id)).rejects.toThrow(DomainError);

    // Supervisor efetiva a reserva e move para Palco Principal
    const alocada = await supervisorA.confirmReservation(reserva.id, {});
    expect(alocada.status).toBe("allocated");
    await supervisorA.moveAllocationLocation(alocada.id, {
      to_location_id: palco.id,
    });

    // Operador PODE conferir e recolher após o evento!
    const retorno = await operatorA.returnAllocation(alocada.id, {
      return_condition: "damaged",
      notes: "Conector de força folgado",
    });
    expect(retorno.remaining_quantity).toBe(0);

    const evDetail = await adminA.getEventDetail(ev.id);
    expect(evDetail.returned_allocations).toHaveLength(1);
    expect(evDetail.returned_allocations[0].return_condition).toBe("damaged");
  });

  it("impede Supervisor de cadastrar empresa, estoque, usuário, dar baixa ou excluir", async () => {
    const { adminA, supervisorA } = await setupMultiCompanyFixture();

    await expect(
      supervisorA.createCompany({ name: "Nova Empresa" })
    ).rejects.toThrow(DomainError);

    await expect(
      supervisorA.createStockLocation({ name: "Galpão B" })
    ).rejects.toThrow(DomainError);

    await expect(
      supervisorA.createMember({
        email: "op@alpha.com",
        full_name: "Operador",
        role: "operator",
      })
    ).rejects.toThrow(DomainError);

    const eq = await supervisorA.createEquipment({
      code: "SUP-01",
      name: "Projetor 5K",
      category: "Vídeo / LED",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });

    // Supervisor não pode dar baixa (retired) nem excluir
    await expect(
      supervisorA.updateEquipment(eq.id, { status: "retired" })
    ).rejects.toThrow(DomainError);

    await expect(supervisorA.deleteEquipment(eq.id)).rejects.toThrow(
      DomainError
    );

    // Administrador consegue dar baixa e depois excluir
    const retired = await adminA.updateEquipment(eq.id, { status: "retired" });
    expect(retired.status).toBe("retired");

    await adminA.deleteEquipment(eq.id);
    expect(await adminA.listEquipmentsWithAvailability()).toHaveLength(0);
  });

  it("permite empréstimo e transferência definitiva de equipamentos entre empresas", async () => {
    const { compB, supervisorA, supervisorB, adminA, adminB } =
      await setupMultiCompanyFixture();

    const cabos = await adminA.createEquipment({
      code: "CAB-XLR",
      name: "Cabo XLR 10m",
      category: "Cabos / Acessórios",
      tracking_type: "bulk",
      total_quantity: 20,
      status: "available",
    });

    // Supervisor Alpha empresta 8 cabos para Empresa Beta
    const loan = await supervisorA.createLoan({
      equipment_id: cabos.id,
      borrower_company_id: compB.id,
      quantity: 8,
      notes: "Empréstimo para show do fim de semana",
    });

    // Alpha fica com 12 livres e 8 emprestados
    let eqAlpha = (await adminA.listEquipmentsWithAvailability())[0];
    expect(eqAlpha.available_quantity).toBe(12);
    expect(eqAlpha.loaned_out_quantity).toBe(8);

    // Beta enxerga os 8 cabos emprestados e pode alocar em evento próprio!
    const eqBetaList = await supervisorB.listEquipmentsWithAvailability();
    expect(eqBetaList).toHaveLength(1);
    expect(eqBetaList[0].is_borrowed).toBe(true);
    expect(eqBetaList[0].available_quantity).toBe(8);

    const evBeta = await supervisorB.createEvent({
      name: "Show Beta",
      venue_name: "Teatro Beta",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T22:00:00Z",
      status: "active",
    });
    const allocBeta = await supervisorB.allocateEquipment({
      equipment_id: cabos.id,
      event_id: evBeta.id,
      location_id: evBeta.locations[0].id,
      quantity: 6,
      mode: "allocate",
    });

    // Beta não pode devolver o empréstimo enquanto estiver alocado no evento
    await expect(supervisorB.returnLoan(loan.id, {})).rejects.toThrow(
      DomainError
    );

    // Beta recolhe do evento e devolve o empréstimo
    await supervisorB.returnAllocation(allocBeta.id, { return_condition: "ok" });
    await supervisorB.returnLoan(loan.id, {});

    eqAlpha = (await adminA.listEquipmentsWithAvailability())[0];
    expect(eqAlpha.available_quantity).toBe(20);
    expect(eqAlpha.loaned_out_quantity).toBe(0);

    // Agora Supervisor Alpha transfere definitivamente 5 cabos para Empresa Beta
    await supervisorA.transferEquipmentToCompany(cabos.id, {
      to_company_id: compB.id,
      quantity: 5,
      notes: "Transferência patrimonial definitiva",
    });

    eqAlpha = (await adminA.listEquipmentsWithAvailability())[0];
    const betaOwned = (await adminB.listEquipmentsWithAvailability()).filter(
      (e) => !e.is_borrowed
    );
    expect(eqAlpha.total_quantity).toBe(15);
    expect(betaOwned).toHaveLength(1);
    expect(betaOwned[0].total_quantity).toBe(5);
  });

  it("permite empréstimo de equipamentos para usuários cadastrados e externos com devolução", async () => {
    const { adminA, supervisorA, operatorA } = await setupMultiCompanyFixture();

    const membro = await adminA.createMember({
      email: "carlos@alpha.com",
      full_name: "Carlos Mendes",
      role: "operator",
    });

    const mic = await adminA.createEquipment({
      code: "MIC-01",
      name: "Microfone Sem Fio Shure ULXD",
      category: "Áudio",
      tracking_type: "bulk",
      total_quantity: 4,
      status: "available",
    });

    // Operador não pode emprestar
    await expect(
      operatorA.createLoan({
        equipment_id: mic.id,
        borrower_type: "user",
        borrower_user_name: "João Externo",
        quantity: 1,
      })
    ).rejects.toThrow(DomainError);

    // Supervisor empresta 2 unidades para membro cadastrado e 1 para usuário externo
    const loanMember = await supervisorA.createLoan({
      equipment_id: mic.id,
      borrower_type: "user",
      borrower_member_id: membro.id,
      quantity: 2,
      notes: "Teste externo em campo",
    });

    const loanExternal = await supervisorA.createLoan({
      equipment_id: mic.id,
      borrower_type: "user",
      borrower_user_name: "João Freelancer",
      borrower_user_email: "joao@freelance.com",
      quantity: 1,
    });

    let eq = (await adminA.listEquipmentsWithAvailability())[0];
    expect(eq.available_quantity).toBe(1);
    expect(eq.loaned_out_quantity).toBe(3);
    expect(eq.active_loans_out).toHaveLength(2);
    expect(eq.active_loans_out.map((l) => l.borrower_name)).toContain(
      "Carlos Mendes"
    );

    const loans = await supervisorA.listLoans();
    expect(loans).toHaveLength(2);
    expect(loans.every((l) => l.borrower_type === "user")).toBe(true);

    // Devolve ambos e confirma estoque restaurado
    await supervisorA.returnLoan(loanMember.id, {});
    await adminA.returnLoan(loanExternal.id, {});

    eq = (await adminA.listEquipmentsWithAvailability())[0];
    expect(eq.available_quantity).toBe(4);
    expect(eq.loaned_out_quantity).toBe(0);
  });

  it("calcula corretamente quantidades e detalhes em eventos, reservados, emprestados e cedidos por local de estoque", async () => {
    const { compB, adminA, supervisorA } = await setupMultiCompanyFixture();

    const galpao = await adminA.createStockLocation({
      name: "Galpão Áudio",
      address: "Rua Central, 100",
    });

    const caixas = await adminA.createEquipment({
      code: "CX-01",
      name: "Caixa Ativa 15",
      category: "Áudio",
      tracking_type: "bulk",
      total_quantity: 10,
      status: "available",
      stock_location_id: galpao.id,
    });

    const ev = await supervisorA.createEvent({
      name: "Feira Tech",
      venue_name: "Pavilhão",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T20:00:00Z",
      status: "active",
    });

    // 4 alocadas em evento, 2 reservadas, 1 emprestada para usuário e 2 cedidas para empresa
    await supervisorA.allocateEquipment({
      equipment_id: caixas.id,
      event_id: ev.id,
      location_id: ev.locations[0].id,
      quantity: 4,
      mode: "allocate",
    });

    await supervisorA.allocateEquipment({
      equipment_id: caixas.id,
      event_id: ev.id,
      location_id: ev.locations[0].id,
      quantity: 2,
      mode: "reserve",
    });

    await supervisorA.createLoan({
      equipment_id: caixas.id,
      borrower_type: "user",
      borrower_user_name: "Técnico Externo",
      quantity: 1,
    });

    await supervisorA.createLoan({
      equipment_id: caixas.id,
      borrower_type: "company",
      borrower_company_id: compB.id,
      quantity: 2,
    });

    const stocks = await adminA.listStockLocations();
    const stats = stocks.find((s) => s.id === galpao.id)!;
    expect(stats.total_units).toBe(10);
    expect(stats.in_events_units).toBe(4);
    expect(stats.reserved_units).toBe(2);
    expect(stats.loaned_users_units).toBe(1);
    expect(stats.ceded_companies_units).toBe(2);
    expect(stats.in_events_details[0].event_name).toBe("Feira Tech");
    expect(stats.reserved_details[0].event_name).toBe("Feira Tech");
    expect(stats.loaned_users_details[0].borrower_name).toBe("Técnico Externo");
    expect(stats.ceded_companies_details[0].borrower_name).toBe("Empresa Beta");
  });

  it("protege o usuário Super (yale.brasileiro@gmail.com) contra exclusão, inativação e mudança de perfil", async () => {
    const { adminA } = await setupMultiCompanyFixture();

    const superUser = await adminA.createMember({
      email: "yale.brasileiro@gmail.com",
      full_name: "Yale Holanda",
      role: "admin",
    });

    await expect(
      adminA.updateMember(superUser.id, { role: "supervisor" })
    ).rejects.toThrow(DomainError);

    await expect(
      adminA.updateMember(superUser.id, { role: "operator" })
    ).rejects.toThrow(DomainError);

    await expect(
      adminA.updateMember(superUser.id, { status: "inactive" })
    ).rejects.toThrow(DomainError);

    await expect(adminA.deleteMember(superUser.id)).rejects.toThrow(
      DomainError
    );

    // Editar apenas o nome continua permitido
    const renamed = await adminA.updateMember(superUser.id, {
      full_name: "Yale Holanda (Super)",
    });
    expect(renamed.full_name).toBe("Yale Holanda (Super)");
    expect(renamed.role).toBe("admin");
  });

  it("permite definir e atualizar horários específicos de funcionamento para locais de eventos", async () => {
    const { supervisorA } = await setupMultiCompanyFixture();

    const ev = await supervisorA.createEvent({
      name: "Festival Noturno",
      venue_name: "Parque de Exposições",
      start_date: "2026-12-10T14:00:00Z",
      end_date: "2026-12-12T06:00:00Z",
      status: "planned",
      initial_locations: [
        {
          name: "Credenciamento",
          operating_start_time: "08:00",
          operating_end_time: "18:00",
          operating_hours_notes: "Todos os dias",
        },
      ],
    });

    expect(ev.locations[0].operating_start_time).toBe("08:00");
    expect(ev.locations[0].operating_end_time).toBe("18:00");
    expect(ev.locations[0].operating_hours_notes).toBe("Todos os dias");

    const palco = await supervisorA.createEventLocation(ev.id, {
      name: "Palco Principal",
      operating_start_time: "19:00",
      operating_end_time: "02:00",
      operating_hours_notes: "Sexta e Sábado (noturno)",
    });
    expect(palco.operating_start_time).toBe("19:00");
    expect(palco.operating_end_time).toBe("02:00");

    const updated = await supervisorA.updateEventLocation(ev.id, palco.id, {
      operating_end_time: "03:00",
    });
    expect(updated.operating_start_time).toBe("19:00");
    expect(updated.operating_end_time).toBe("03:00");
  });

  it("agenda, executa e cancela movimentações de equipamentos entre locais do mesmo evento", async () => {
    const { adminA, supervisorA, operatorA } = await setupMultiCompanyFixture();

    const cabos = await adminA.createEquipment({
      code: "CAB-AG-01",
      name: "Cabo HDMI 15m",
      category: "Cabos / Acessórios",
      tracking_type: "bulk",
      total_quantity: 10,
      status: "available",
    });

    const ev = await supervisorA.createEvent({
      name: "Congresso Multi-Salas",
      venue_name: "Centro Expo",
      start_date: "2026-12-10T08:00:00Z",
      end_date: "2026-12-11T22:00:00Z",
      status: "active",
      initial_locations: [
        { name: "Auditório A" },
        { name: "Palco Principal" },
        { name: "Sala VIP" },
      ],
    });

    const audA = ev.locations.find((l) => l.name === "Auditório A")!;
    const palco = ev.locations.find((l) => l.name === "Palco Principal")!;
    const vip = ev.locations.find((l) => l.name === "Sala VIP")!;

    const alloc = await supervisorA.allocateEquipment({
      equipment_id: cabos.id,
      event_id: ev.id,
      location_id: audA.id,
      quantity: 10,
      mode: "allocate",
    });

    // Operador não pode agendar movimentação
    await expect(
      operatorA.createScheduledMove(alloc.id, {
        to_location_id: palco.id,
        scheduled_for: "2026-12-10T14:00:00Z",
        quantity: 4,
      })
    ).rejects.toThrow(DomainError);

    // Supervisor agenda 4 cabos para Palco e 6 para Sala VIP
    const sm1 = await supervisorA.createScheduledMove(alloc.id, {
      to_location_id: palco.id,
      scheduled_for: "2026-12-10T14:00:00Z",
      quantity: 4,
      notes: "Após palestra da manhã",
    });

    const sm2 = await supervisorA.createScheduledMove(alloc.id, {
      to_location_id: vip.id,
      scheduled_for: "2026-12-10T16:00:00Z",
      quantity: 6,
    });

    // Não permite agendar acima das 10 unidades alocadas
    await expect(
      supervisorA.createScheduledMove(alloc.id, {
        to_location_id: palco.id,
        scheduled_for: "2026-12-10T18:00:00Z",
        quantity: 1,
      })
    ).rejects.toThrow(DomainError);

    // Executa o primeiro agendamento (move 4 cabos para Palco)
    const executed = await supervisorA.executeScheduledMove(sm1.id, {});
    expect(executed.status).toBe("executed");

    // Cancela o segundo agendamento
    const cancelled = await supervisorA.cancelScheduledMove(sm2.id);
    expect(cancelled.status).toBe("cancelled");

    const detail = await supervisorA.getEventDetail(ev.id);
    const allocPalco = detail.allocations.find(
      (a) => a.current_location_id === palco.id
    );
    const allocAudA = detail.allocations.find(
      (a) => a.current_location_id === audA.id
    );
    expect(allocPalco?.quantity).toBe(4);
    expect(allocAudA?.quantity).toBe(6);
    expect(detail.scheduled_moves).toHaveLength(2);
    expect(detail.movements.some((m) => m.action === "move_location")).toBe(
      true
    );
  });

  it("atualiza status do evento automaticamente para Em Andamento na janela e Concluído aguardando recolha após término", async () => {
    const { repo, adminA, supervisorA, operatorA } =
      await setupMultiCompanyFixture();

    const now = Date.now();
    const hour = 3600_000;

    // 1. Evento futuro planejado -> permanece planned
    const futureEv = await supervisorA.createEvent({
      name: "Evento Futuro",
      venue_name: "Auditório Futuro",
      start_date: new Date(now + 24 * hour).toISOString(),
      end_date: new Date(now + 48 * hour).toISOString(),
      status: "planned",
    });
    expect(futureEv.status).toBe("planned");
    expect(futureEv.awaiting_return).toBe(false);

    // 2. Evento planejado dentro da janela atual -> vira active automaticamente
    const liveEv = await supervisorA.createEvent({
      name: "Evento em Janela Atual",
      venue_name: "Centro Expo",
      start_date: new Date(now - 2 * hour).toISOString(),
      end_date: new Date(now + 6 * hour).toISOString(),
      status: "planned",
    });
    expect(liveEv.status).toBe("active");

    // 3. Aloca equipamento no evento em andamento e simula passagem do horário de término
    const proj = await adminA.createEquipment({
      code: "PROJ-AUTO-01",
      name: "Projetor Laser 10k",
      category: "Vídeo / LED",
      tracking_type: "unique",
      total_quantity: 1,
      status: "available",
    });

    const alloc = await supervisorA.allocateEquipment({
      equipment_id: proj.id,
      event_id: liveEv.id,
      location_id: liveEv.locations[0].id,
      quantity: 1,
      mode: "allocate",
    });

    // Atualiza datas diretamente no repositório simulando que o evento já terminou
    await repo.updateEvent(liveEv.id, {
      start_date: new Date(now - 10 * hour).toISOString(),
      end_date: new Date(now - 1 * hour).toISOString(),
      status: "active",
    });

    // Mesmo quando consultado por um Operador, o status vira completed + awaiting_return = true
    const detailAfterEnd = await operatorA.getEventDetail(liveEv.id);
    expect(detailAfterEnd.status).toBe("completed");
    expect(detailAfterEnd.awaiting_return).toBe(true);
    expect(detailAfterEnd.pending_return_units_count).toBe(1);

    // Aparece no Dashboard como evento aguardando recolha
    const dash = await operatorA.getDashboard();
    expect(dash.kpis.awaiting_return_events).toBe(1);
    expect(
      dash.active_and_upcoming_events.some(
        (e) => e.id === liveEv.id && e.awaiting_return
      )
    ).toBe(true);

    // Não permite novas alocações após encerramento
    const eq2 = await adminA.createEquipment({
      code: "CAB-AUTO-02",
      name: "Cabo XLR",
      category: "Cabos / Acessórios",
      tracking_type: "bulk",
      total_quantity: 5,
      status: "available",
    });
    await expect(
      supervisorA.allocateEquipment({
        equipment_id: eq2.id,
        event_id: liveEv.id,
        location_id: liveEv.locations[0].id,
        quantity: 1,
        mode: "allocate",
      })
    ).rejects.toThrow(DomainError);

    // Operador recolhe o equipamento -> awaiting_return passa para false
    await operatorA.returnAllocation(alloc.id, { return_condition: "ok" });
    const detailAfterReturn = await supervisorA.getEventDetail(liveEv.id);
    expect(detailAfterReturn.status).toBe("completed");
    expect(detailAfterReturn.awaiting_return).toBe(false);
    expect(detailAfterReturn.pending_return_units_count).toBe(0);

    // 4. Evento cancelado nunca muda automaticamente pela janela
    const cancelledEv = await supervisorA.createEvent({
      name: "Evento Cancelado",
      venue_name: "Salão B",
      start_date: new Date(now - 2 * hour).toISOString(),
      end_date: new Date(now + 2 * hour).toISOString(),
      status: "cancelled",
    });
    expect(cancelledEv.status).toBe("cancelled");
  });

  it("reúne pendências de devolução (eventos concluídos, empréstimos a usuários e cessões) respeitando RBAC", async () => {
    const { repo, compB, adminA, supervisorA, operatorA } =
      await setupMultiCompanyFixture();

    const now = Date.now();
    const hour = 3600_000;

    const eq = await adminA.createEquipment({
      code: "MIC-PEND-01",
      name: "Microfone Sem Fio",
      category: "Áudio",
      tracking_type: "bulk",
      total_quantity: 10,
      status: "available",
    });

    // 1. Evento concluído com 2 unidades alocadas aguardando recolha
    const ev = await supervisorA.createEvent({
      name: "Workshop Encerrado",
      venue_name: "Sala 1",
      start_date: new Date(now - 2 * hour).toISOString(),
      end_date: new Date(now + 2 * hour).toISOString(),
      status: "active",
    });

    const alloc = await supervisorA.allocateEquipment({
      equipment_id: eq.id,
      event_id: ev.id,
      location_id: ev.locations[0].id,
      quantity: 2,
      mode: "allocate",
    });

    // Encerra a janela do evento no repositório
    await repo.updateEvent(ev.id, {
      start_date: new Date(now - 8 * hour).toISOString(),
      end_date: new Date(now - 1 * hour).toISOString(),
    });

    // 2. Empréstimo a usuário vencido (em atraso)
    const userLoan = await supervisorA.createLoan({
      equipment_id: eq.id,
      borrower_type: "user",
      borrower_user_name: "Ana Técnica",
      quantity: 1,
      expected_return_date: new Date(now - 24 * hour).toISOString(),
    });

    // 3. Cessão para outra empresa ainda dentro do prazo
    const companyLoan = await supervisorA.createLoan({
      equipment_id: eq.id,
      borrower_type: "company",
      borrower_company_id: compB.id,
      quantity: 3,
      expected_return_date: new Date(now + 48 * hour).toISOString(),
    });

    // Supervisor/Admin vê todas as 3 categorias
    const supPend = await supervisorA.getPendencies();
    expect(supPend.summary.event_items).toBe(1);
    expect(supPend.summary.event_units).toBe(2);
    expect(supPend.summary.user_loan_items).toBe(1);
    expect(supPend.summary.user_loan_units).toBe(1);
    expect(supPend.summary.company_loan_items).toBe(1);
    expect(supPend.summary.company_loan_units).toBe(3);
    expect(supPend.summary.total_items).toBe(3);
    expect(supPend.summary.total_units).toBe(6);
    expect(supPend.summary.overdue_items).toBe(2); // 1 evento encerrado + 1 empréstimo vencido
    expect(supPend.user_loans[0].is_overdue).toBe(true);
    expect(supPend.company_loans[0].is_overdue).toBe(false);

    // Operador vê apenas recolha de eventos concluídos
    const opPend = await operatorA.getPendencies();
    expect(opPend.summary.event_items).toBe(1);
    expect(opPend.user_loans).toHaveLength(0);
    expect(opPend.company_loans).toHaveLength(0);

    // Após recolha e devoluções, pendências zeram completamente
    await operatorA.returnAllocation(alloc.id, { return_condition: "ok" });
    await supervisorA.returnLoan(userLoan.id, {});
    await supervisorA.returnLoan(companyLoan.id, {});

    const cleared = await supervisorA.getPendencies();
    expect(cleared.summary.total_items).toBe(0);
    expect(cleared.summary.total_units).toBe(0);
  });
});
