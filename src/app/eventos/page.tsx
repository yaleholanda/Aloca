"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BookmarkCheck,
  Boxes,
  CalendarRange,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { EventFormModal } from "@/components/events/EventFormModal";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { prefetchUrl, useCachedQuery } from "@/lib/client-cache";
import { EVENT_STATUS_LABELS, formatDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EventStatus, EventSummary } from "@/types/domain";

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

export default function EventsPage() {
  const router = useRouter();
  const { permissions } = useSession();
  const toast = useToast();
  const {
    data: eventsRes,
    loading,
    error,
    setError,
    reload: load,
  } = useCachedQuery<{ events: EventSummary[] }>("/api/events", {
    errorMessage: "Erro ao carregar eventos.",
  });
  const events = useMemo(() => eventsRes?.events ?? [], [eventsRes]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "awaiting_return" | EventStatus
  >("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EventSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter === "awaiting_return") {
        if (!ev.awaiting_return) return false;
      } else if (statusFilter !== "all" && ev.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.venue_name.toLowerCase().includes(q) ||
        (ev.client_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [events, search, statusFilter]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      setError(null);
      await apiFetch(`/api/events/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`Evento "${deleteTarget.name}" excluído.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao excluir evento.";
      setError(msg);
      toast.error(msg);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Eventos
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Acompanhe reservas, alocações em setores internos e conferência
            pós-evento.
          </p>
        </div>
        {permissions.canManageEvents && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Novo Evento
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar evento por nome, cliente ou espaço..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as "all" | "awaiting_return" | EventStatus
            )
          }
          className="input-field"
        >
          <option value="all">Todos os status</option>
          <option value="active">Em Andamento</option>
          <option value="planned">Planejado</option>
          <option value="awaiting_return">Concluído • Aguardando recolha</option>
          <option value="completed">Concluído</option>
          <option value="cancelled">Cancelado</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando eventos...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="h-6 w-6" />}
          title="Nenhum evento encontrado"
          description="Os eventos cadastrados nesta empresa aparecerão aqui."
          action={
            permissions.canManageEvents ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                Criar Evento
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((ev) => (
            <div
              key={ev.id}
              onMouseEnter={() => prefetchUrl(`/api/events/${ev.id}`)}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-2xs transition ${
                ev.awaiting_return
                  ? "border-amber-300 hover:border-amber-400"
                  : "border-slate-200 hover:border-indigo-200"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/eventos/${ev.id}`}
                      className="text-base font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {ev.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {ev.venue_name}
                      {ev.client_name ? ` • ${ev.client_name}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <p className="text-slate-500">Início</p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {formatDateTime(ev.start_date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Término</p>
                    <p className="mt-0.5 font-medium text-slate-800">
                      {formatDateTime(ev.end_date)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                    <strong>{ev.locations_count}</strong> locais
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <strong>{ev.reserved_units_count}</strong> reservados
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-indigo-700">
                    <Boxes className="h-3.5 w-3.5" />
                    <strong>{ev.allocated_units_count}</strong> alocados
                  </span>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="flex gap-1">
                  {permissions.canManageEvents && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(ev);
                        setModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      title="Editar evento"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  {permissions.canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ev)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Excluir evento (Admin)"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <Link
                  href={`/eventos/${ev.id}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    ev.awaiting_return
                      ? "bg-amber-100 text-amber-900 hover:bg-amber-200"
                      : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  }`}
                >
                  {ev.awaiting_return ? "Conferir / Recolher" : "Abrir Evento"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {permissions.canManageEvents && (
        <EventFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          event={editing}
          onSaved={(createdId) => {
            toast.success(
              editing ? "Evento atualizado!" : "Evento criado com sucesso!"
            );
            load();
            if (!editing && createdId) {
              router.push(`/eventos/${createdId}`);
            }
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
        onConfirm={confirmDelete}
        title="Excluir Evento"
        description={`Tem certeza que deseja excluir o evento "${deleteTarget?.name}" e todos os seus setores internos? Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir Evento"
        variant="danger"
      />
    </div>
  );
}
