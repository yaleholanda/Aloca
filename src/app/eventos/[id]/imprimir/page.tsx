"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  CalendarRange,
  ClipboardList,
  Clock,
  MapPin,
  Printer,
  Square,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import {
  ALLOCATION_STATUS_LABELS,
  EVENT_STATUS_LABELS,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EventDetail } from "@/types/domain";

export default function EventPrintPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { session } = useSession();

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Print section toggles (hidden on paper)
  const [showSchedule, setShowSchedule] = useState(true);
  const [showChecklist, setShowChecklist] = useState(true);
  const [showByLocation, setShowByLocation] = useState(true);
  const [showScheduledMoves, setShowScheduledMoves] = useState(true);
  const [showSignatures, setShowSignatures] = useState(true);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ event: EventDetail }>(
        `/api/events/${eventId}`
      );
      setEvent(res.event);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar dados do evento."
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const sortedAllocations = useMemo(() => {
    if (!event) return [];
    return [...event.allocations].sort((a, b) => {
      const cat = a.equipment.category.localeCompare(b.equipment.category);
      if (cat !== 0) return cat;
      return a.equipment.code.localeCompare(b.equipment.code);
    });
  }, [event]);

  const pendingScheduledMoves = useMemo(
    () => (event?.scheduled_moves ?? []).filter((m) => m.status === "pending"),
    [event]
  );

  const reservedUnits = useMemo(
    () =>
      (event?.allocations ?? [])
        .filter((a) => a.status === "reserved")
        .reduce((sum, a) => sum + a.quantity, 0),
    [event]
  );

  const allocatedUnits = useMemo(
    () =>
      (event?.allocations ?? [])
        .filter((a) => a.status === "allocated")
        .reduce((sum, a) => sum + a.quantity, 0),
    [event]
  );

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Preparando folha de impressão do evento...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="space-y-4">
        <Link
          href={`/eventos/${eventId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao Evento
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || "Evento não encontrado."}
        </div>
      </div>
    );
  }

  const emittedAt = formatDateTime(new Date().toISOString());

  return (
    <div className="space-y-6 print:space-y-4">
      {/* Control Bar (never printed) */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href={`/eventos/${event.id}`}
              className="btn-secondary py-1.5 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Evento
            </Link>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Área de Impressão — Folha de Campo do Evento
              </h1>
              <p className="text-xs text-slate-500">
                Selecione as seções desejadas e clique em Imprimir ou Salvar PDF
                (formato A4).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary"
          >
            <Printer className="h-4 w-4" />
            Imprimir / Salvar PDF
          </button>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showSchedule}
              onChange={(e) => setShowSchedule(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Agenda de Locais e Horários
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showChecklist}
              onChange={(e) => setShowChecklist(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Checklist de Material (Saída / Retorno)
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showByLocation}
              onChange={(e) => setShowByLocation(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Distribuição por Local
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showScheduledMoves}
              onChange={(e) => setShowScheduledMoves(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Movimentações Agendadas
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={showSignatures}
              onChange={(e) => setShowSignatures(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Observações e Assinaturas
          </label>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Document Header */}
        <header className="border-b-2 border-slate-900 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-indigo-700 print:text-slate-700">
                {session?.activeCompany?.name || "Aloca"} • Ordem de Serviço /
                Checklist de Evento
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                {event.name}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                <strong>Espaço:</strong> {event.venue_name}
                {event.client_name ? ` • Cliente: ${event.client_name}` : ""}
              </p>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <span className="inline-block rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-semibold text-slate-900">
                {EVENT_STATUS_LABELS[event.status]}
              </span>
              <p className="mt-1.5">Emitido em: {emittedAt}</p>
              {session?.user.fullName && <p>Por: {session.user.fullName}</p>}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">
                Período do Evento
              </span>
              <span className="mt-0.5 block font-semibold text-slate-900">
                {formatDateTime(event.start_date)}
              </span>
              <span className="block text-[11px] text-slate-600">
                até {formatDateTime(event.end_date)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">
                Locais / Setores
              </span>
              <span className="mt-0.5 block text-base font-bold text-slate-900">
                {event.locations.length}
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">
                Material Necessário
              </span>
              <span className="mt-0.5 block text-base font-bold text-slate-900">
                {reservedUnits + allocatedUnits} un.
              </span>
              <span className="block text-[11px] text-slate-600">
                {allocatedUnits} aloc. • {reservedUnits} res.
              </span>
            </div>
            <div>
              <span className="block text-[10px] font-semibold uppercase text-slate-500">
                Movimentações Agendadas
              </span>
              <span className="mt-0.5 block text-base font-bold text-slate-900">
                {pendingScheduledMoves.length}
              </span>
            </div>
          </div>
        </header>

        {/* SECTION 1: Agenda dos Locais e Horários */}
        {showSchedule && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="flex items-center gap-2 border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
              <CalendarRange className="h-4 w-4 text-indigo-700 print:text-slate-800" />
              1. Agenda do Evento — Locais e Horários de Funcionamento
            </h3>

            {event.locations.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Nenhum local cadastrado neste evento.
              </p>
            ) : (
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                    <th className="px-2.5 py-2">Local / Setor</th>
                    <th className="px-2.5 py-2">Horário de Funcionamento</th>
                    <th className="px-2.5 py-2">Responsável</th>
                    <th className="px-2.5 py-2">Referência / Observação</th>
                    <th className="px-2.5 py-2 text-right">Qtd. Itens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {event.locations.map((loc) => {
                    const unitsHere = event.allocations
                      .filter((a) => a.current_location_id === loc.id)
                      .reduce((s, a) => s + a.quantity, 0);
                    const hoursText =
                      loc.operating_start_time && loc.operating_end_time
                        ? `${loc.operating_start_time} – ${loc.operating_end_time}`
                        : loc.operating_start_time
                          ? `A partir das ${loc.operating_start_time}`
                          : loc.operating_end_time
                            ? `Até ${loc.operating_end_time}`
                            : "Horário geral do evento";

                    return (
                      <tr key={loc.id}>
                        <td className="px-2.5 py-2 font-semibold text-slate-900">
                          {loc.name}
                        </td>
                        <td className="px-2.5 py-2">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900">
                            <Clock className="h-3 w-3 text-slate-500" />
                            {hoursText}
                          </span>
                          {loc.operating_hours_notes && (
                            <p className="text-[11px] text-slate-600">
                              {loc.operating_hours_notes}
                            </p>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-slate-700">
                          {loc.responsible_person || "—"}
                        </td>
                        <td className="px-2.5 py-2 text-slate-600">
                          {loc.description || "—"}
                        </td>
                        <td className="px-2.5 py-2 text-right font-semibold text-slate-900">
                          {unitsHere} un.
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* SECTION 2: Checklist Consolidado de Material Necessário */}
        {showChecklist && (
          <section className="mt-6">
            <h3 className="flex items-center gap-2 border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
              <ClipboardList className="h-4 w-4 text-indigo-700 print:text-slate-800" />
              2. Checklist de Material Necessário (Saída &amp; Recolhimento)
            </h3>

            {sortedAllocations.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Nenhum equipamento reservado ou alocado para este evento.
              </p>
            ) : (
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                    <th className="w-12 px-2 py-2 text-center">Saída</th>
                    <th className="px-2 py-2">Código / Equipamento</th>
                    <th className="px-2 py-2">Origem (Estoque)</th>
                    <th className="px-2 py-2">Destino (Setor)</th>
                    <th className="px-2 py-2 text-center">Status</th>
                    <th className="px-2 py-2 text-right">Qtd.</th>
                    <th className="w-14 px-2 py-2 text-center">Retorno</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedAllocations.map((a) => (
                    <tr key={a.id} className="break-inside-avoid">
                      <td className="px-2 py-2 text-center">
                        <Square className="mx-auto h-4 w-4 text-slate-500" />
                      </td>
                      <td className="px-2 py-2">
                        <span className="font-mono font-bold text-slate-900">
                          {a.equipment.code}
                        </span>{" "}
                        <span className="font-medium text-slate-900">
                          {a.equipment.name}
                        </span>
                        <p className="text-[10px] text-slate-500">
                          {a.equipment.category}
                          {a.equipment.serial_number
                            ? ` • S/N: ${a.equipment.serial_number}`
                            : ""}
                          {a.notes ? ` • Obs: ${a.notes}` : ""}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-slate-700">
                        {a.equipment.base_location}
                      </td>
                      <td className="px-2 py-2 font-medium text-slate-900">
                        {a.location.name}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          {ALLOCATION_STATUS_LABELS[a.status]}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-bold text-slate-900">
                        {a.quantity}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <Square className="mx-auto h-4 w-4 text-slate-500" />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                    <td colSpan={5} className="px-2 py-2 text-right">
                      Total Geral de Unidades:
                    </td>
                    <td className="px-2 py-2 text-right">
                      {reservedUnits + allocatedUnits}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            )}
          </section>
        )}

        {/* SECTION 3: Distribuição por Local / Setor */}
        {showByLocation && event.locations.length > 0 && (
          <section className="mt-6">
            <h3 className="flex items-center gap-2 border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
              <MapPin className="h-4 w-4 text-indigo-700 print:text-slate-800" />
              3. Distribuição de Equipamentos por Local / Setor
            </h3>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {event.locations.map((loc) => {
                const locItems = event.allocations.filter(
                  (a) => a.current_location_id === loc.id
                );
                return (
                  <div
                    key={loc.id}
                    className="break-inside-avoid rounded-xl border border-slate-300 p-3"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-1.5">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {loc.name}
                        </p>
                        {(loc.operating_start_time ||
                          loc.operating_end_time) && (
                          <p className="font-mono text-[10px] text-slate-600">
                            Horário: {loc.operating_start_time || "—"} –{" "}
                            {loc.operating_end_time || "—"}
                          </p>
                        )}
                      </div>
                      {loc.responsible_person && (
                        <span className="text-[10px] text-slate-600">
                          Resp.: <strong>{loc.responsible_person}</strong>
                        </span>
                      )}
                    </div>

                    {locItems.length === 0 ? (
                      <p className="mt-2 text-[11px] italic text-slate-400">
                        Sem equipamentos atribuídos.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1 text-[11px]">
                        {locItems.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="min-w-0 truncate">
                              <span className="font-mono font-semibold">
                                {item.equipment.code}
                              </span>{" "}
                              {item.equipment.name}
                              {item.status === "reserved" ? " (Res.)" : ""}
                            </span>
                            <span className="shrink-0 font-bold">
                              {item.quantity} un.
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 4: Agenda de Movimentações Programadas */}
        {showScheduledMoves && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="flex items-center gap-2 border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
              <CalendarClock className="h-4 w-4 text-indigo-700 print:text-slate-800" />
              4. Agenda de Movimentações Programadas
            </h3>

            {pendingScheduledMoves.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Nenhuma movimentação interna agendada para este evento.
              </p>
            ) : (
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100 text-[11px] font-semibold uppercase text-slate-700">
                    <th className="w-12 px-2 py-2 text-center">Feito</th>
                    <th className="px-2 py-2">Data / Hora</th>
                    <th className="px-2 py-2">Equipamento</th>
                    <th className="px-2 py-2">Trajeto</th>
                    <th className="px-2 py-2 text-right">Qtd.</th>
                    <th className="px-2 py-2">Instruções</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pendingScheduledMoves.map((sm) => (
                    <tr key={sm.id}>
                      <td className="px-2 py-2 text-center">
                        <Square className="mx-auto h-4 w-4 text-slate-500" />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 font-mono font-semibold text-slate-900">
                        {formatDateTime(sm.scheduled_for)}
                      </td>
                      <td className="px-2 py-2">
                        <span className="font-mono font-semibold">
                          {sm.equipment_code}
                        </span>{" "}
                        {sm.equipment_name}
                      </td>
                      <td className="px-2 py-2 font-medium text-slate-900">
                        {sm.from_location_name} → {sm.to_location_name}
                      </td>
                      <td className="px-2 py-2 text-right font-bold">
                        {sm.quantity}
                      </td>
                      <td className="px-2 py-2 text-slate-600">
                        {sm.notes || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {/* SECTION 5: Observações & Assinaturas */}
        {showSignatures && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="border-b border-slate-300 pb-1.5 text-sm font-bold uppercase tracking-wide text-slate-900">
              5. Observações Gerais e Conferência
            </h3>

            {event.notes && (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <strong>Notas do evento:</strong> {event.notes}
              </div>
            )}

            <div className="mt-3 space-y-4">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Anotações de Campo / Ocorrências:
              </p>
              <div className="h-6 border-b border-dashed border-slate-300" />
              <div className="h-6 border-b border-dashed border-slate-300" />
              <div className="h-6 border-b border-dashed border-slate-300" />
            </div>

            <div className="mt-8 grid grid-cols-1 gap-8 pt-4 text-center text-xs sm:grid-cols-3">
              <div>
                <div className="border-b border-slate-800 pt-6" />
                <p className="mt-1.5 font-semibold text-slate-900">
                  Liberação / Saída de Estoque
                </p>
                <p className="text-[10px] text-slate-500">
                  Nome, assinatura e data/hora
                </p>
              </div>
              <div>
                <div className="border-b border-slate-800 pt-6" />
                <p className="mt-1.5 font-semibold text-slate-900">
                  Coordenação Técnica do Evento
                </p>
                <p className="text-[10px] text-slate-500">
                  Nome, assinatura e data/hora
                </p>
              </div>
              <div>
                <div className="border-b border-slate-800 pt-6" />
                <p className="mt-1.5 font-semibold text-slate-900">
                  Conferência / Recolhimento Pós-Evento
                </p>
                <p className="text-[10px] text-slate-500">
                  Nome, assinatura e data/hora
                </p>
              </div>
            </div>
          </section>
        )}
      </article>
    </div>
  );
}
