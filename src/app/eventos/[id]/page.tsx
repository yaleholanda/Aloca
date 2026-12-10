"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookmarkCheck,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MapPin,
  MoveRight,
  Pencil,
  PlayCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  User,
  XCircle,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import {
  AllocateEquipmentModal,
  MoveLocationModal,
  ReturnAllocationModal,
  ScheduleMoveModal,
  TransferEventModal,
} from "@/components/events/AllocationActionModals";
import { EventFormModal } from "@/components/events/EventFormModal";
import { LocationFormModal } from "@/components/events/LocationFormModal";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { useCachedQuery } from "@/lib/client-cache";
import {
  EVENT_STATUS_LABELS,
  MOVEMENT_ACTION_LABELS,
  RETURN_CONDITION_LABELS,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type {
  EnrichedAllocation,
  EnrichedScheduledMove,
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
  const { permissions } = useSession();
  const toast = useToast();

  const {
    data: eventRes,
    loading,
    error,
    setError,
    reload: load,
  } = useCachedQuery<{ event: EventDetail }>(
    eventId ? `/api/events/${eventId}` : null,
    { errorMessage: "Erro ao carregar detalhes do evento." }
  );
  const event = eventRes?.event ?? null;
  const [activeTab, setActiveTab] = useState<
    "locations" | "reserved" | "scheduled" | "checkin" | "history"
  >("locations");
  const [search, setSearch] = useState("");

  // Modals
  const [editEventOpen, setEditEventOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<EventLocation | null>(
    null
  );
  const [allocateOpen, setAllocateOpen] = useState(false);
  const [allocateMode, setAllocateMode] = useState<"reserve" | "allocate">(
    "allocate"
  );
  const [allocateDefaultLoc, setAllocateDefaultLoc] = useState<
    string | undefined
  >(undefined);
  const [moveTarget, setMoveTarget] = useState<EnrichedAllocation | null>(null);
  const [scheduleTarget, setScheduleTarget] =
    useState<EnrichedAllocation | null>(null);
  const [transferTarget, setTransferTarget] =
    useState<EnrichedAllocation | null>(null);
  const [returnTarget, setReturnTarget] = useState<EnrichedAllocation | null>(
    null
  );
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    variant: "danger" | "primary";
    onRun: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const allocatedItems = useMemo(
    () => (event?.allocations ?? []).filter((a) => a.status === "allocated"),
    [event]
  );

  const reservedItems = useMemo(
    () => (event?.allocations ?? []).filter((a) => a.status === "reserved"),
    [event]
  );

  const filteredAllocated = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allocatedItems;
    return allocatedItems.filter(
      (a) =>
        a.equipment.code.toLowerCase().includes(q) ||
        a.equipment.name.toLowerCase().includes(q) ||
        a.location.name.toLowerCase().includes(q)
    );
  }, [allocatedItems, search]);

  const filteredReserved = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return reservedItems;
    return reservedItems.filter(
      (a) =>
        a.equipment.code.toLowerCase().includes(q) ||
        a.equipment.name.toLowerCase().includes(q) ||
        a.location.name.toLowerCase().includes(q)
    );
  }, [reservedItems, search]);

  const pendingScheduledMoves = useMemo(
    () => (event?.scheduled_moves ?? []).filter((m) => m.status === "pending"),
    [event]
  );

  const pastScheduledMoves = useMemo(
    () => (event?.scheduled_moves ?? []).filter((m) => m.status !== "pending"),
    [event]
  );

  async function executeConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onRun();
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  async function handleExecuteScheduledMove(sm: EnrichedScheduledMove) {
    try {
      setError(null);
      await apiFetch(`/api/scheduled-moves/${sm.id}/execute`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      toast.success(
        `Movimentação executada: ${sm.equipment_code} → ${sm.to_location_name}.`
      );
      await load();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao executar movimentação agendada.";
      setError(msg);
      toast.error(msg);
    }
  }

  function handleCancelScheduledMove(sm: EnrichedScheduledMove) {
    setConfirmState({
      title: "Cancelar Movimentação Agendada",
      description: `Deseja cancelar o agendamento de "${sm.equipment_code} - ${sm.equipment_name}" para "${sm.to_location_name}"?`,
      confirmLabel: "Cancelar Agendamento",
      variant: "danger",
      onRun: async () => {
        try {
          setError(null);
          await apiFetch(`/api/scheduled-moves/${sm.id}/cancel`, {
            method: "POST",
          });
          toast.success("Agendamento cancelado.");
          await load();
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Erro ao cancelar agendamento.";
          setError(msg);
          toast.error(msg);
        }
      },
    });
  }

  async function handleStatusChange(nextStatus: EventStatus) {
    if (!event) return;
    try {
      setError(null);
      await apiFetch(`/api/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Status do evento atualizado para "${EVENT_STATUS_LABELS[nextStatus]}".`);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao alterar status.";
      setError(msg);
      toast.error(msg);
    }
  }

  function handleDeleteLocation(loc: EventLocation) {
    if (!event) return;
    setConfirmState({
      title: "Remover Local do Evento",
      description: `Tem certeza que deseja excluir o local "${loc.name}" deste evento?`,
      confirmLabel: "Remover Local",
      variant: "danger",
      onRun: async () => {
        try {
          setError(null);
          await apiFetch(`/api/events/${event.id}/locations/${loc.id}`, {
            method: "DELETE",
          });
          toast.success(`Local "${loc.name}" removido.`);
          await load();
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Erro ao remover local.";
          setError(msg);
          toast.error(msg);
        }
      },
    });
  }

  async function handleConfirmReservation(alloc: EnrichedAllocation) {
    try {
      setError(null);
      await apiFetch(`/api/allocations/${alloc.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({
          notes: "Reserva confirmada e alocada em campo",
        }),
      });
      toast.success(
        `Reserva efetivada! ${alloc.equipment.code} agora está alocado em ${alloc.location.name}.`
      );
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao efetivar reserva.";
      setError(msg);
      toast.error(msg);
    }
  }

  function handleCancelReservation(alloc: EnrichedAllocation) {
    setConfirmState({
      title: "Cancelar Reserva",
      description: `Deseja cancelar e excluir a reserva de "${alloc.equipment.code} - ${alloc.equipment.name}" (${alloc.quantity} un.)? As unidades voltarão a ficar disponíveis.`,
      confirmLabel: "Cancelar Reserva",
      variant: "danger",
      onRun: async () => {
        try {
          setError(null);
          await apiFetch(`/api/allocations/${alloc.id}`, { method: "DELETE" });
          toast.success("Reserva cancelada e estoque liberado.");
          await load();
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Erro ao cancelar reserva.";
          setError(msg);
          toast.error(msg);
        }
      },
    });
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

  const allocatedUnits = allocatedItems.reduce((sum, a) => sum + a.quantity, 0);
  const reservedUnits = reservedItems.reduce((sum, a) => sum + a.quantity, 0);
  const canOperateEvent = event.status === "planned" || event.status === "active";

  return (
    <div className="space-y-6">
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
              {event.awaiting_return && (
                <Badge variant="amber">
                  <ClipboardCheck className="h-3 w-3" />
                  Aguardando recolha ({event.pending_return_units_count} un.)
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.venue_name}
                {event.client_name ? ` • ${event.client_name}` : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
                {formatDateTime(event.start_date)} →{" "}
                {formatDateTime(event.end_date)}
              </span>
            </div>
            {event.notes && (
              <p className="text-xs text-slate-500">{event.notes}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/eventos/${event.id}/imprimir`}
              className="btn-secondary"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir / Checklist
            </Link>

            {permissions.canManageEvents && (
              <>
                <select
                  aria-label="Alterar status do evento"
                  value={event.status}
                  onChange={(e) =>
                    handleStatusChange(e.target.value as EventStatus)
                  }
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

                {permissions.canReserve && (
                  <button
                    type="button"
                    disabled={!canOperateEvent || event.locations.length === 0}
                    onClick={() => {
                      setAllocateMode("reserve");
                      setAllocateDefaultLoc(event.locations[0]?.id);
                      setAllocateOpen(true);
                    }}
                    className="btn-secondary"
                  >
                    <BookmarkCheck className="h-4 w-4 text-amber-600" />
                    Reservar
                  </button>
                )}

                {permissions.canAllocate && (
                  <button
                    type="button"
                    disabled={!canOperateEvent || event.locations.length === 0}
                    onClick={() => {
                      setAllocateMode("allocate");
                      setAllocateDefaultLoc(event.locations[0]?.id);
                      setAllocateOpen(true);
                    }}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" />
                    Alocar
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {event.awaiting_return && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-5 py-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ClipboardCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Evento concluído — aguardando recolha dos equipamentos
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                Ainda restam{" "}
                <strong>{event.pending_return_units_count} unidade(s)</strong>{" "}
                pendente(s) neste evento (
                {allocatedUnits > 0 ? `${allocatedUnits} alocada(s)` : ""}
                {allocatedUnits > 0 && reservedUnits > 0 ? " e " : ""}
                {reservedUnits > 0 ? `${reservedUnits} reservada(s)` : ""}).
                Realize a conferência pós-evento para encerrar a pendência.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setActiveTab(allocatedUnits > 0 ? "checkin" : "reserved")
            }
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-700"
          >
            <ClipboardCheck className="h-4 w-4" />
            {allocatedUnits > 0
              ? "Conferir e Recolher"
              : "Ver Reservas Pendentes"}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab("locations")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "locations"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Alocados por Local ({allocatedUnits})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("reserved")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "reserved"
                ? "bg-amber-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Reservados ({reservedUnits})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("scheduled")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "scheduled"
                ? "bg-sky-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Agendadas ({pendingScheduledMoves.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("checkin")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "checkin"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Conferência Pós-Evento ({allocatedItems.length} pend.)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "history"
                ? "bg-slate-800 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Histórico ({event.movements.length})
          </button>
        </div>

        {(activeTab === "locations" || activeTab === "reserved") && (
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

      {/* TAB 1: Mapa por Local (Alocados) */}
      {activeTab === "locations" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {event.locations.map((loc) => {
            const itemsHere = filteredAllocated.filter(
              (a) => a.current_location_id === loc.id
            );
            const unitsHere = itemsHere.reduce((sum, a) => sum + a.quantity, 0);

            return (
              <div
                key={loc.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs"
              >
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
                    {(loc.operating_start_time ||
                      loc.operating_end_time ||
                      loc.operating_hours_notes) && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Badge variant="sky">
                          <Clock className="h-3 w-3" />
                          {loc.operating_start_time && loc.operating_end_time
                            ? `${loc.operating_start_time} – ${loc.operating_end_time}`
                            : loc.operating_start_time
                              ? `A partir das ${loc.operating_start_time}`
                              : loc.operating_end_time
                                ? `Até ${loc.operating_end_time}`
                                : "Horário especial"}
                        </Badge>
                        {loc.operating_hours_notes && (
                          <span className="text-[11px] text-slate-500">
                            {loc.operating_hours_notes}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {canOperateEvent && permissions.canAllocate && (
                      <button
                        type="button"
                        onClick={() => {
                          setAllocateMode("allocate");
                          setAllocateDefaultLoc(loc.id);
                          setAllocateOpen(true);
                        }}
                        className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        + Alocar
                      </button>
                    )}
                    {permissions.canManageEvents && (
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
                    )}
                    {permissions.canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteLocation(loc)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Excluir local (Admin)"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 p-4">
                  {itemsHere.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400">
                      Nenhum equipamento alocado neste setor no momento.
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

                          {/* Inline pending scheduled moves for this allocation */}
                          {pendingScheduledMoves
                            .filter((sm) => sm.allocation_id === alloc.id)
                            .map((sm) => {
                              const isDue =
                                new Date(sm.scheduled_for).getTime() <=
                                Date.now();
                              return (
                                <div
                                  key={sm.id}
                                  className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                                    isDue
                                      ? "border-amber-300 bg-amber-50 text-amber-900"
                                      : "border-sky-200 bg-sky-50/70 text-sky-900"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                                    <span className="font-semibold">
                                      Agendada {formatDateTime(sm.scheduled_for)}
                                    </span>
                                    <ArrowRight className="h-3 w-3" />
                                    <strong>{sm.to_location_name}</strong>
                                    {sm.quantity !== alloc.quantity && (
                                      <span>({sm.quantity} un.)</span>
                                    )}
                                  </div>
                                  {permissions.canAllocate && (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleExecuteScheduledMove(sm)
                                        }
                                        className="rounded bg-sky-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-sky-700"
                                      >
                                        Executar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCancelScheduledMove(sm)
                                        }
                                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-white/80"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5">
                            {permissions.canAllocate && (
                              <>
                                <button
                                  type="button"
                                  disabled={event.locations.length < 2}
                                  onClick={() => setMoveTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40"
                                >
                                  <MoveRight className="h-3 w-3" />
                                  Mover Local
                                </button>
                                <button
                                  type="button"
                                  disabled={event.locations.length < 2}
                                  onClick={() => setScheduleTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-40"
                                >
                                  <CalendarClock className="h-3 w-3" />
                                  Agendar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setTransferTarget(alloc)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
                                >
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Outro Evento
                                </button>
                              </>
                            )}
                            {permissions.canCheckInPostEvent && (
                              <button
                                type="button"
                                onClick={() => setReturnTarget(alloc)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <ClipboardCheck className="h-3 w-3" />
                                Conferir / Recolher
                              </button>
                            )}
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

      {/* TAB 2: Reservados */}
      {activeTab === "reserved" && (
        <div>
          {filteredReserved.length === 0 ? (
            <EmptyState
              icon={<BookmarkCheck className="h-6 w-6" />}
              title="Nenhum equipamento reservado"
              description="Equipamentos pré-reservados para este evento aparecem aqui antes da saída para o campo."
              action={
                canOperateEvent && permissions.canReserve ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAllocateMode("reserve");
                      setAllocateDefaultLoc(event.locations[0]?.id);
                      setAllocateOpen(true);
                    }}
                    className="btn-primary"
                  >
                    <BookmarkCheck className="h-4 w-4" />
                    Reservar Equipamento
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
                      <th className="px-4 py-3">Setor Previsto</th>
                      <th className="px-4 py-3">Qtd.</th>
                      <th className="px-4 py-3">Reservado por</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReserved.map((alloc) => (
                      <tr key={alloc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {alloc.equipment.code}
                          </span>
                          <p className="font-medium text-slate-900">
                            {alloc.equipment.name}
                          </p>
                          {alloc.notes && (
                            <p className="text-xs text-slate-500">
                              {alloc.notes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant="amber">{alloc.location.name}</Badge>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-800">
                          {alloc.quantity} un.
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {alloc.assigned_by ?? "—"}
                          <p className="text-[11px] text-slate-400">
                            {formatDateTime(alloc.allocated_at)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end gap-1.5">
                            {permissions.canAllocate && (
                              <button
                                type="button"
                                onClick={() => handleConfirmReservation(alloc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                Efetivar Alocação
                              </button>
                            )}
                            {permissions.canDelete && (
                              <button
                                type="button"
                                onClick={() => handleCancelReservation(alloc)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                title="Cancelar/Excluir reserva (Admin)"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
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

      {/* TAB 2.5: Movimentações Agendadas */}
      {activeTab === "scheduled" && (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-sky-600" />
              Movimentações Agendadas Pendentes ({pendingScheduledMoves.length})
            </h2>

            {pendingScheduledMoves.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="h-6 w-6" />}
                title="Nenhuma movimentação agendada"
                description='Na aba "Alocados por Local", clique em "Agendar" em qualquer equipamento para programar a troca de setor com data e hora.'
              />
            ) : (
              <div className="space-y-3">
                {pendingScheduledMoves.map((sm) => {
                  const isDue =
                    new Date(sm.scheduled_for).getTime() <= Date.now();
                  return (
                    <div
                      key={sm.id}
                      className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between ${
                        isDue
                          ? "border-amber-300 ring-1 ring-amber-200"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={isDue ? "amber" : "sky"}>
                            <Clock className="h-3 w-3" />
                            {formatDateTime(sm.scheduled_for)}
                            {isDue ? " • Horário atingido" : ""}
                          </Badge>
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {sm.equipment_code}
                          </span>
                          <span className="text-sm font-semibold text-slate-900">
                            {sm.equipment_name}
                          </span>
                          <Badge variant="slate">{sm.quantity} un.</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                          <span>{sm.from_location_name}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                          <strong className="text-slate-900">
                            {sm.to_location_name}
                          </strong>
                          <span className="text-slate-400">•</span>
                          <span>Agendado por {sm.scheduled_by}</span>
                        </div>
                        {sm.notes && (
                          <p className="text-xs text-slate-500">{sm.notes}</p>
                        )}
                      </div>

                      {permissions.canAllocate && (
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleExecuteScheduledMove(sm)}
                            className="btn-primary py-1.5 text-xs"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            Executar Agora
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelScheduledMove(sm)}
                            className="btn-secondary py-1.5 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {pastScheduledMoves.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Agendamentos Concluídos / Cancelados (
                {pastScheduledMoves.length})
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Horário Previsto</th>
                        <th className="px-4 py-3">Equipamento</th>
                        <th className="px-4 py-3">Trajeto</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pastScheduledMoves.map((sm) => (
                        <tr key={sm.id}>
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-500">
                            {formatDateTime(sm.scheduled_for)}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-indigo-700">
                              {sm.equipment_code}
                            </span>{" "}
                            <span className="font-medium text-slate-900">
                              {sm.equipment_name} ({sm.quantity} un.)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {sm.from_location_name} → {sm.to_location_name}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                sm.status === "executed" ? "emerald" : "slate"
                              }
                            >
                              {sm.status === "executed"
                                ? `Executada (${sm.executed_by ?? "—"})`
                                : "Cancelada"}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: Conferência / Recolhimento Pós-Evento (Admin, Supervisor e Operador) */}
      {activeTab === "checkin" && (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ClipboardCheck className="h-4 w-4 text-emerald-600" />
              Pendentes de Conferência e Recolhimento ({allocatedItems.length})
            </h2>

            {allocatedItems.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center text-sm font-medium text-emerald-800">
                <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-emerald-600" />
                Todos os equipamentos alocados neste evento já foram conferidos e
                recolhidos!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {allocatedItems.map((alloc) => (
                  <div
                    key={alloc.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-indigo-700">
                          {alloc.equipment.code}
                        </span>
                        <Badge variant="slate">{alloc.quantity} un.</Badge>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {alloc.equipment.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Setor atual: <strong>{alloc.location.name}</strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setReturnTarget(alloc)}
                      className="btn-primary shrink-0 bg-emerald-600 hover:bg-emerald-700"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      Conferir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {event.returned_allocations.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Já Conferidos e Recolhidos ({event.returned_allocations.length})
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Equipamento</th>
                        <th className="px-4 py-3">Condição</th>
                        <th className="px-4 py-3">Conferido por</th>
                        <th className="px-4 py-3">Observações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {event.returned_allocations.map((ret) => (
                        <tr key={ret.id}>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-indigo-700">
                              {ret.equipment.code}
                            </span>{" "}
                            <span className="font-medium text-slate-900">
                              {ret.equipment.name} ({ret.quantity} un.)
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                ret.return_condition === "damaged"
                                  ? "rose"
                                  : ret.return_condition === "missing_parts"
                                    ? "amber"
                                    : "emerald"
                              }
                            >
                              {
                                RETURN_CONDITION_LABELS[
                                  ret.return_condition ?? "ok"
                                ]
                              }
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {ret.checked_by ?? "—"} •{" "}
                            {formatDateTime(ret.checked_at ?? ret.returned_at)}
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {ret.return_notes || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: Histórico */}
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
                        : "Estoque Base"}
                    </span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <span className="font-medium text-slate-900">
                      {m.to_event_name
                        ? `${m.to_event_name} • ${m.to_location_name ?? "—"}`
                        : "Estoque Base"}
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
      {permissions.canManageEvents && (
        <>
          <EventFormModal
            open={editEventOpen}
            onClose={() => setEditEventOpen(false)}
            event={event}
            onSaved={() => {
              toast.success("Evento atualizado com sucesso!");
              load();
            }}
          />
          <LocationFormModal
            open={locationModalOpen}
            onClose={() => setLocationModalOpen(false)}
            eventId={event.id}
            location={editingLocation}
            onSaved={() => {
              toast.success(
                editingLocation ? "Local atualizado!" : "Local adicionado ao evento!"
              );
              load();
            }}
          />
        </>
      )}

      {(permissions.canReserve || permissions.canAllocate) && (
        <AllocateEquipmentModal
          open={allocateOpen}
          onClose={() => setAllocateOpen(false)}
          eventId={event.id}
          locations={event.locations}
          defaultLocationId={allocateDefaultLoc}
          defaultMode={allocateMode}
          onCompleted={() => {
            toast.success(
              allocateMode === "reserve"
                ? "Equipamento reservado para o evento!"
                : "Equipamento alocado em campo!"
            );
            load();
          }}
        />
      )}

      {permissions.canAllocate && (
        <>
          <MoveLocationModal
            allocation={moveTarget}
            locations={event.locations}
            onClose={() => setMoveTarget(null)}
            onCompleted={() => {
              toast.success("Equipamento movimentado para o novo local!");
              load();
            }}
          />
          <ScheduleMoveModal
            allocation={scheduleTarget}
            locations={event.locations}
            onClose={() => setScheduleTarget(null)}
            onCompleted={() => {
              toast.success("Movimentação agendada com sucesso!");
              load();
            }}
          />
          <TransferEventModal
            allocation={transferTarget}
            onClose={() => setTransferTarget(null)}
            onCompleted={() => {
              toast.success("Equipamento transferido para o outro evento!");
              load();
            }}
          />
        </>
      )}

      <ReturnAllocationModal
        allocation={returnTarget}
        onClose={() => setReturnTarget(null)}
        onCompleted={() => {
          toast.success("Conferência registrada e estoque atualizado!");
          load();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        loading={confirmLoading}
        onConfirm={executeConfirm}
        title={confirmState?.title ?? ""}
        description={confirmState?.description ?? ""}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant ?? "danger"}
      />
    </div>
  );
}
