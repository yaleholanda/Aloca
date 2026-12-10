"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  CalendarRange,
  CheckCircle2,
  MapPin,
  Plus,
  Wrench,
} from "lucide-react";
import { EquipmentFormModal } from "@/components/equipments/EquipmentFormModal";
import { EventFormModal } from "@/components/events/EventFormModal";
import { Badge } from "@/components/ui/Badge";
import {
  EVENT_STATUS_LABELS,
  MOVEMENT_ACTION_LABELS,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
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
    case "allocate":
      return "indigo" as const;
    case "move_location":
      return "sky" as const;
    case "transfer_event":
      return "violet" as const;
    case "return":
      return "emerald" as const;
    case "status_change":
      return "amber" as const;
  }
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [eqModalOpen, setEqModalOpen] = useState(false);
  const [evModalOpen, setEvModalOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<DashboardData>("/api/dashboard");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Visão Geral
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Acompanhe o estoque, eventos ativos e movimentações de equipamentos
            em tempo real.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setEqModalOpen(true)}
            className="btn-secondary"
          >
            <Plus className="h-4 w-4" />
            Novo Equipamento
          </button>
          <button
            type="button"
            onClick={() => setEvModalOpen(true)}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Novo Evento
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Unidades no Inventário
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Boxes className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? "—" : data?.kpis.total_units ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {loading
              ? "Carregando..."
              : `${data?.kpis.total_equipment_records ?? 0} cadastros ativos`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Em Eventos Agora
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <MapPin className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? "—" : data?.kpis.allocated_units ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {loading
              ? "Carregando..."
              : `${data?.kpis.active_events ?? 0} evento(s) em andamento`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Disponíveis na Base
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-emerald-700">
            {loading ? "—" : data?.kpis.available_units ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Prontos para alocação</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Em Manutenção
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Wrench className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold text-amber-700">
            {loading ? "—" : data?.kpis.maintenance_records ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {loading
              ? "Carregando..."
              : `${data?.kpis.total_movements ?? 0} movimentações registradas`}
          </p>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Active & Upcoming Events */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Eventos Ativos e Próximos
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
                Nenhum evento ativo ou planejado. Clique em &ldquo;Novo Evento&rdquo;
                para começar.
              </p>
            ) : (
              data.active_and_upcoming_events.map((ev) => (
                <Link
                  key={ev.id}
                  href={`/eventos/${ev.id}`}
                  className="block rounded-xl border border-slate-200 p-4 transition hover:border-indigo-300 hover:bg-indigo-50/30"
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
                    <Badge variant={eventBadgeVariant(ev.status)}>
                      {EVENT_STATUS_LABELS[ev.status]}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      {formatDate(ev.start_date)} → {formatDate(ev.end_date)}
                    </span>
                    <span className="font-medium text-slate-800">
                      {ev.locations_count} locais
                    </span>
                    <span className="font-medium text-indigo-700">
                      {ev.allocated_units_count} un. alocadas
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Recent Movements Feed */}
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
                    <div className="flex items-center gap-2">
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
                      {m.from_event_name
                        ? `${m.from_event_name} (${m.from_location_name ?? "—"})`
                        : "Depósito Base"}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-medium text-slate-900">
                      {m.to_event_name
                        ? `${m.to_event_name} (${m.to_location_name ?? "—"})`
                        : "Depósito Base"}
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

      <EquipmentFormModal
        open={eqModalOpen}
        onClose={() => setEqModalOpen(false)}
        onSaved={load}
      />
      <EventFormModal
        open={evModalOpen}
        onClose={() => setEvModalOpen(false)}
        onSaved={() => load()}
      />
    </div>
  );
}
