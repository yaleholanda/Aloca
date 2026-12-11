"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  BookmarkCheck,
  CalendarRange,
  CheckCircle2,
  Handshake,
  MapPin,
  Plus,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { EquipmentFormModal } from "@/components/equipments/EquipmentFormModal";
import { EventFormModal } from "@/components/events/EventFormModal";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/ToastProvider";
import { prefetchUrl, useCachedQuery } from "@/lib/client-cache";
import {
  EVENT_STATUS_LABELS,
  MOVEMENT_ACTION_LABELS,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import type { DashboardData, EventStatus, MovementAction } from "@/types/domain";

function eventBadgeVariant(status: EventStatus) {
  switch (status) {
    case "active":
      return "emerald" as const;
    case "planned":
      return "sky" as const;
    case "completed":
      return "slate" as const;
    case "cancelled":
      return "rose" as const;
  }
}

function actionBadgeVariant(action: MovementAction) {
  switch (action) {
    case "reserve":
      return "amber" as const;
    case "allocate":
      return "indigo" as const;
    case "move_location":
      return "sky" as const;
    case "transfer_event":
    case "transfer_company":
      return "violet" as const;
    case "return":
    case "loan_return":
      return "emerald" as const;
    case "loan_out":
      return "amber" as const;
    case "retire":
      return "rose" as const;
    case "status_change":
      return "slate" as const;
  }
}

export default function DashboardPage() {
  const { session, permissions } = useSession();
  const toast = useToast();
  const { data, loading, error, reload: load } = useCachedQuery<DashboardData>(
    "/api/dashboard",
    { errorMessage: "Erro ao carregar dashboard." }
  );
  const [eqModalOpen, setEqModalOpen] = useState(false);
  const [evModalOpen, setEvModalOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Visão Geral — {session?.activeCompany?.name ?? "Aloca"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {session?.activeRole === "operator"
              ? "Acompanhe equipamentos reservados, alocados em eventos e realize conferências pós-evento."
              : "Acompanhe inventário, reservas, eventos ativos, empréstimos e movimentações da empresa."}
          </p>
        </div>

        {(permissions.canManageEquipments || permissions.canManageEvents) && (
          <div className="flex flex-wrap gap-2.5">
            {permissions.canManageEquipments && (
              <button
                type="button"
                onClick={() => setEqModalOpen(true)}
                className="btn-secondary"
              >
                <Plus className="h-4 w-4" />
                Novo Equipamento
              </button>
            )}
            {permissions.canManageEvents && (
              <button
                type="button"
                onClick={() => setEvModalOpen(true)}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                Novo Evento
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* First-steps guide when company inventory is still empty */}
      {!loading &&
        data &&
        data.kpis.total_equipment_records === 0 &&
        permissions.canManageEquipments && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5">
            <h2 className="text-sm font-bold text-indigo-950">
              Comece em 3 passos simples
            </h2>
            <p className="mt-0.5 text-xs text-indigo-800">
              Siga esta ordem para manter o estoque e os eventos organizados
              desde o primeiro dia:
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {permissions.canManageStockLocations && (
                <Link
                  href="/estoques"
                  className="rounded-xl border border-indigo-200 bg-white p-3.5 transition hover:border-indigo-400"
                >
                  <p className="text-xs font-bold text-indigo-700">
                    1. Locais de Estoque
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Defina os depósitos ou galpões onde seus equipamentos ficam
                    guardados.
                  </p>
                </Link>
              )}
              <button
                type="button"
                onClick={() => setEqModalOpen(true)}
                className="rounded-xl border border-indigo-200 bg-white p-3.5 text-left transition hover:border-indigo-400"
              >
                <p className="text-xs font-bold text-indigo-700">
                  2. Cadastrar Equipamentos
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Adicione itens únicos (patrimônio) ou lotes por quantidade.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setEvModalOpen(true)}
                className="rounded-xl border border-indigo-200 bg-white p-3.5 text-left transition hover:border-indigo-400"
              >
                <p className="text-xs font-bold text-indigo-700">
                  3. Criar Evento e Alocar
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Configure setores, horários, reserve ou aloque e imprima o
                  checklist.
                </p>
              </button>
            </div>
          </div>
        )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Link
          href="/equipamentos?visao=inventario"
          onMouseEnter={() => prefetchUrl("/api/equipments")}
          onFocus={() => prefetchUrl("/api/equipments")}
          className="group block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-indigo-300 hover:bg-indigo-50/25 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-indigo-700">
              Inventário
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-100">
              <Boxes className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900">
            {loading ? "—" : data?.kpis.total_units ?? 0}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {loading
                ? "..."
                : `${data?.kpis.total_equipment_records ?? 0} itens`}
            </span>
            <ArrowRight className="h-3 w-3 text-indigo-500 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </p>
        </Link>

        <Link
          href="/equipamentos?visao=reservados"
          onMouseEnter={() => prefetchUrl("/api/equipments")}
          onFocus={() => prefetchUrl("/api/equipments")}
          className="group block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-amber-300 hover:bg-amber-50/30 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-amber-700">
              Reservados
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 transition group-hover:bg-amber-100">
              <BookmarkCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-amber-700">
            {loading ? "—" : data?.kpis.reserved_units ?? 0}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Aguardando saída</span>
            <ArrowRight className="h-3 w-3 text-amber-600 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </p>
        </Link>

        <Link
          href="/equipamentos?visao=em_eventos"
          onMouseEnter={() => prefetchUrl("/api/equipments")}
          onFocus={() => prefetchUrl("/api/equipments")}
          className="group block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-sky-300 hover:bg-sky-50/30 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-sky-700">
              Em Eventos
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 transition group-hover:bg-sky-100">
              <MapPin className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900">
            {loading ? "—" : data?.kpis.allocated_units ?? 0}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {loading
                ? "..."
                : `${data?.kpis.active_events ?? 0} evento(s) ativos`}
            </span>
            <ArrowRight className="h-3 w-3 text-sky-600 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </p>
        </Link>

        <Link
          href="/equipamentos?visao=emprestados"
          onMouseEnter={() => prefetchUrl("/api/equipments")}
          onFocus={() => prefetchUrl("/api/equipments")}
          className="group block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-violet-300 hover:bg-violet-50/30 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-violet-700">
              Cessão / Empréstimo
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 transition group-hover:bg-violet-100">
              <Handshake className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-violet-700">
            {loading ? "—" : data?.kpis.loaned_out_units ?? 0}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Empresas e usuários</span>
            <ArrowRight className="h-3 w-3 text-violet-600 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </p>
        </Link>

        <Link
          href="/equipamentos?visao=disponiveis"
          onMouseEnter={() => prefetchUrl("/api/equipments")}
          onFocus={() => prefetchUrl("/api/equipments")}
          className="group col-span-2 block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50/30 hover:shadow-sm lg:col-span-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 group-hover:text-emerald-700">
              Disponíveis
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 transition group-hover:bg-emerald-100">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-emerald-700">
            {loading ? "—" : data?.kpis.available_units ?? 0}
          </p>
          <p className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Livres na base</span>
            <ArrowRight className="h-3 w-3 text-emerald-600 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </p>
        </Link>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Eventos Ativos, Próximos e em Recolha
              </h2>
            </div>
            <Link
              href="/eventos"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Ver todos →
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {loading ? (
              <p className="text-sm text-slate-500">Carregando eventos...</p>
            ) : !data?.active_and_upcoming_events.length ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                Nenhum evento ativo ou planejado nesta empresa.
              </p>
            ) : (
              data.active_and_upcoming_events.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/eventos/${ev.id}`}
                  onMouseEnter={() => prefetchUrl(`/api/events/${ev.id}`)}
                  onFocus={() => prefetchUrl(`/api/events/${ev.id}`)}
                  className={`block rounded-xl border p-4 transition ${
                    ev.awaiting_return
                      ? "border-amber-300 bg-amber-50/40 hover:border-amber-400 hover:bg-amber-50/70"
                      : "border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {ev.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {ev.venue_name}
                        {ev.client_name ? ` • ${ev.client_name}` : ""}
                      </p>
                    </div>
                    {ev.awaiting_return ? (
                      <Badge variant="amber">
                        Concluído • Aguardando recolha
                      </Badge>
                    ) : (
                      <Badge variant={eventBadgeVariant(ev.status)}>
                        {EVENT_STATUS_LABELS[ev.status]}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span>
                      {formatDate(ev.start_date)} → {formatDate(ev.end_date)}
                    </span>
                    <span className="font-medium text-amber-700">
                      {ev.reserved_units_count} res.
                    </span>
                    <span className="font-medium text-indigo-700">
                      {ev.allocated_units_count} aloc.
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Últimas Movimentações
              </h2>
            </div>
            <Link
              href="/movimentacoes"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Histórico completo →
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {loading ? (
              <p className="text-sm text-slate-500">Carregando histórico...</p>
            ) : !data?.recent_movements.length ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Nenhuma movimentação registrada ainda.
              </p>
            ) : (
              data.recent_movements.map((m) => (
                <div key={m.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={actionBadgeVariant(m.action)}>
                        {MOVEMENT_ACTION_LABELS[m.action]}
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {m.equipment_code}
                      </span>
                      <span className="text-xs font-medium text-slate-900">
                        {m.equipment_name}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {m.quantity} un.
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatDateTime(m.created_at)}
                    </span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <span>
                      {m.from_company_name
                        ? m.from_company_name
                        : m.from_event_name
                          ? `${m.from_event_name} (${m.from_location_name ?? "—"})`
                          : "Estoque Base"}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-medium text-slate-900">
                      {m.to_company_name
                        ? m.to_company_name
                        : m.to_event_name
                          ? `${m.to_event_name} (${m.to_location_name ?? "—"})`
                          : "Estoque Base"}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-500">Por {m.performed_by}</span>
                  </div>
                  {m.notes && (
                    <p className="mt-1 text-[11px] text-slate-500">{m.notes}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {permissions.canManageEquipments && (
        <EquipmentFormModal
          open={eqModalOpen}
          onClose={() => setEqModalOpen(false)}
          onSaved={() => {
            toast.success("Equipamento salvo com sucesso!");
            load();
          }}
        />
      )}
      {permissions.canManageEvents && (
        <EventFormModal
          open={evModalOpen}
          onClose={() => setEvModalOpen(false)}
          onSaved={() => {
            toast.success("Evento criado com sucesso!");
            load();
          }}
        />
      )}
    </div>
  );
}
