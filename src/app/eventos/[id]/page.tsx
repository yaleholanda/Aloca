"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Boxes,
  CalendarRange,
  Clock,
  CornerUpLeft,
  MapPin,
  MoveRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
} from "lucide-react";
import {
  AllocateEquipmentModal,
  MoveLocationModal,
  ReturnAllocationModal,
  TransferEventModal,
} from "@/components/events/AllocationActionModals";
import { EventFormModal } from "@/components/events/EventFormModal";
import { LocationFormModal } from "@/components/events/LocationFormModal";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  EVENT_STATUS_LABELS,
  MOVEMENT_ACTION_LABELS,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type {
  EnrichedAllocation,
  EventDetail,
  EventLocation,
  EventStatus,
} from "@/types/domain";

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

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;

  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"locations" | "list" | "history">(
    "locations"
  );
  const [search, setSearch] = useState("");

  // Modals state
  const [editEventOpen, setEditEventOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<EventLocation | null>(
    null
  );
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [allocateDefaultLoc, setAllocateDefaultLoc] = useState<
    string | undefined
  >(undefined);
  const [moveTarget, setMoveTarget] = useState<EnrichedAllocation | null>(null);
  const [transferTarget, setTransferTarget] =
    useState<EnrichedAllocation | null>(null);
  const [returnTarget, setReturnTarget] = useState<EnrichedAllocation | null>(
    null
  );

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ event: EventDetail }>(
        `/api/events/${eventId}`
      );
      setEvent(res.event);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar detalhes do evento."
      );
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredAllocations = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    if (!q) return event.allocations;
    return event.allocations.filter(
      (a) =>
        a.equipment.code.toLowerCase().includes(q) ||
        a.equipment.name.toLowerCase().includes(q) ||
        a.location.name.toLowerCase().includes(q)
    );
  }, [event, search]);

  async function handleStatusChange(nextStatus: EventStatus) {
    if (!event) return;
    try {
      setError(null);
      await apiFetch(`/api/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao alterar status.");
    }
  }

  async function handleDeleteLocation(loc: EventLocation) {
    if (!event) return;
    if (!window.confirm(`Remover o local "${loc.name}" deste evento?`)) return;
    try {
      setError(null);
      await apiFetch(`/api/events/${event.id}/locations/${loc.id}`, {
        method: "DELETE",
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao remover local.");
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Carregando central do evento...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="space-y-4">
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar para Eventos
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
          {error || "Evento não encontrado."}
        </div>
      </div>
    );
  }

  const totalUnits = event.allocations.reduce((sum, a) => sum + a.quantity, 0);
  const canAllocate = event.status === "planned" || event.status === "active";

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div>
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Eventos
        </Link>

        <div className="mt-3 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {event.name}
              </h1>
              <Badge variant={eventBadgeVariant(event.status)}>
                {EVENT_STATUS_LABELS[event.status]}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.venue_name}
                {event.client_name ? ` • ${event.client_name}` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
                {formatDateTime(event.start_date)} → {formatDateTime(event.end_date)}
              </span>
            </div>
            {event.notes && (
              <p className="text-xs text-slate-500">{event.notes}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Alterar status do evento"
              value={event.status}
              onChange={(e) => handleStatusChange(e.target.value as EventStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="planned">Status: Planejado</option>
              <option value="active">Status: Em Andamento</option>
              <option value="completed">Status: Concluído</option>
              <option value="cancelled">Status: Cancelado</option>
            </select>

            <button
              type="button"
              onClick={() => setEditEventOpen(true)}
              className="btn-secondary"
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingLocation(null);
                setLocationModalOpen(true);
              }}
              className="btn-secondary"
            >
              <MapPin className="h-3.5 w-3.5" />
              Novo Local
            </button>

            <button
              type="button"
              disabled={!canAllocate || event.locations.length === 0}
              onClick={() => {
                setAllocateDefaultLoc(event.locations[0]?.id);
                setAllocateOpen(true);
              }}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Alocar Equipamento
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Quick Stats + Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("locations")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === "locations"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Mapa por Local ({event.locations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("list")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === "list"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Alocações Ativas ({totalUnits} un.)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === "history"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Histórico ({event.movements.length})
          </button>
        </div>

        {activeTab !== "history" && (
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Filtrar por equipamento ou local..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9"
            />
          </div>
        )}
      </div>

      {/* TAB 1: Mapa por Local (Multi-Local View) */}
      {activeTab === "locations" && (
        <div className="space-y-4">
          {event.locations.length === 0 ? (
            <EmptyState
              icon={<MapPin className="h-6 w-6" />}
              title="Nenhum local cadastrado neste evento"
              description="Crie os setores internos do evento (ex: Palco Principal, Backstage, Credenciamento) para alocar e movimentar equipamentos."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingLocation(null);
                    setLocationModalOpen(true);
                  }}
                  className="btn-primary"
                >
                  <Plus className="h-4 w-4" />
                  Adicionar Local
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {event.locations.map((loc) => {
                const itemsHere = filteredAllocations.filter(
                  (a) => a.current_location_id === loc.id
                );
                const unitsHere = itemsHere.reduce(
                  (sum, a) => sum + a.quantity,
                  0
                );

                return (
                  <div
                    key={loc.id}
                    className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs"
                  >
                    {/* Location Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-indigo-600" />
                          <h2 className="truncate text-sm font-bold text-slate-900">
                            {loc.name}
                          </h2>
                          <Badge variant={unitsHere > 0 ? "indigo" : "slate"}>
                            {unitsHere} un.
                          </Badge>
                        </div>
                        {loc.description && (
                          <p className="mt-1 text-xs text-slate-500">
                            {loc.description}
                          </p>
                        )}
                        {loc.responsible_person && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                            <User className="h-3 w-3" />
                            Responsável: <strong>{loc.responsible_person}</strong>
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {canAllocate && (
                          <button
                            type="button"
                            onClick={() => {
                              setAllocateDefaultLoc(loc.id);
                              setAllocateOpen(true);
                            }}
                            className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                            title="Alocar equipamento direto neste local"
                          >
                            + Alocar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLocation(loc);
                            setLocationModalOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Editar local"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLocation(loc)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remover local"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Items inside this location */}
                    <div className="flex-1 p-4">
                      {itemsHere.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                          Nenhum equipamento neste setor no momento.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {itemsHere.map((alloc) => (
                            <div
                              key={alloc.id}
                              className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-indigo-200 hover:bg-white"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-slate-200">
                                      {alloc.equipment.code}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-900">
                                      {alloc.equipment.name}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    {alloc.equipment.category}
                                    {alloc.assigned_by
                                      ? ` • Resp.: ${alloc.assigned_by}`
                                      : ""}
                                    {alloc.notes ? ` • ${alloc.notes}` : ""}
                                  </p>
                                </div>
                                <Badge
                                  variant={
                                    alloc.equipment.tracking_type === "bulk"
                                      ? "sky"
                                      : "slate"
                                  }
                                >
                                  {alloc.quantity} un.
                                </Badge>
                              </div>

                              {/* Action Bar */}
                              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5">
                                <button
                                  type="button"
                                  disabled={event.locations.length < 2}
                                  onClick={() => setMoveTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <MoveRight className="h-3 w-3" />
                                  Mover Local
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTransferTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100"
                                >
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Outro Evento
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReturnTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                                >
                                  <CornerUpLeft className="h-3 w-3" />
                                  Devolver
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Lista Completa */}
      {activeTab === "list" && (
        <div>
          {filteredAllocations.length === 0 ? (
            <EmptyState
              icon={<Boxes className="h-6 w-6" />}
              title="Nenhum equipamento alocado neste evento"
              description="Aloque equipamentos do estoque para acompanhar sua posição em cada setor do evento."
              action={
                canAllocate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAllocateDefaultLoc(event.locations[0]?.id);
                      setAllocateOpen(true);
                    }}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Alocar Equipamento
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Equipamento</th>
                      <th className="px-4 py-3">Local Atual</th>
                      <th className="px-4 py-3">Qtd.</th>
                      <th className="px-4 py-3">Alocado em</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAllocations.map((alloc) => (
                      <tr key={alloc.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {alloc.equipment.code}
                          </span>
                          <p className="font-medium text-slate-900">
                            {alloc.equipment.name}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant="indigo">
                            <MapPin className="h-3 w-3" />
                            {alloc.location.name}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800">
                          {alloc.quantity} un.
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500">
                          {formatDateTime(alloc.allocated_at)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={event.locations.length < 2}
                              onClick={() => setMoveTarget(alloc)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Mover Local
                            </button>
                            <button
                              type="button"
                              onClick={() => setTransferTarget(alloc)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Outro Evento
                            </button>
                            <button
                              type="button"
                              onClick={() => setReturnTarget(alloc)}
                              className="btn-secondary px-2.5 py-1 text-xs"
                            >
                              Devolver
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Histórico do Evento */}
      {activeTab === "history" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          {event.movements.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhuma movimentação registrada neste evento ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {event.movements.map((m) => (
                <div key={m.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="indigo">
                        {MOVEMENT_ACTION_LABELS[m.action]}
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {m.equipment_code}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">
                        {m.equipment_name}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {m.quantity} un.
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(m.created_at)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <span>
                      {m.from_event_name
                        ? `${m.from_event_name} • ${m.from_location_name ?? "—"}`
                        : "Depósito Base"}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-medium text-slate-900">
                      {m.to_event_name
                        ? `${m.to_event_name} • ${m.to_location_name ?? "—"}`
                        : "Depósito Base"}
                    </span>
                    <span className="text-slate-400">•</span>
                    <span>Por {m.performed_by}</span>
                  </div>
                  {m.notes && (
                    <p className="mt-1 text-xs text-slate-500">{m.notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <EventFormModal
        open={editEventOpen}
        onClose={() => setEditEventOpen(false)}
        event={event}
        onSaved={() => load()}
      />

      <LocationFormModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        eventId={event.id}
        location={editingLocation}
        onSaved={load}
      />

      <AllocateEquipmentModal
        open={allocateOpen}
        onClose={() => setAllocateOpen(false)}
        eventId={event.id}
        locations={event.locations}
        defaultLocationId={allocateDefaultLoc}
        onCompleted={load}
      />

      <MoveLocationModal
        allocation={moveTarget}
        locations={event.locations}
        onClose={() => setMoveTarget(null)}
        onCompleted={load}
      />

      <TransferEventModal
        allocation={transferTarget}
        onClose={() => setTransferTarget(null)}
        onCompleted={load}
      />

      <ReturnAllocationModal
        allocation={returnTarget}
        onClose={() => setReturnTarget(null)}
        onCompleted={load}
      />
    </div>
  );
}
