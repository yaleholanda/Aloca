"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookmarkCheck,
  Building2,
  CalendarRange,
  ExternalLink,
  Handshake,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Warehouse,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { StockLocationWithStats } from "@/types/domain";

type DetailModalState = {
  location: StockLocationWithStats;
  kind: "reserved" | "in_events" | "loaned_users" | "ceded_companies";
} | null;

export default function StockLocationsPage() {
  const { permissions } = useSession();
  const toast = useToast();
  const [locations, setLocations] = useState<StockLocationWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StockLocationWithStats | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<StockLocationWithStats | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [detailModal, setDetailModal] = useState<DetailModalState>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ stock_locations: StockLocationWithStats[] }>(
        "/api/stock-locations"
      );
      setLocations(res.stock_locations);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar locais de estoque."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (permissions.canManageStockLocations) {
      load();
    } else {
      setLoading(false);
    }
  }, [load, permissions.canManageStockLocations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        (loc.address ?? "").toLowerCase().includes(q) ||
        (loc.description ?? "").toLowerCase().includes(q)
    );
  }, [locations, search]);

  if (!permissions.canManageStockLocations) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
        title="Acesso restrito a Administradores"
        description="Apenas o Administrador pode cadastrar, editar ou excluir locais de estoque da empresa."
      />
    );
  }

  function openCreate() {
    setEditing(null);
    setName("");
    setAddress("");
    setDescription("");
    setModalOpen(true);
  }

  function openEdit(loc: StockLocationWithStats) {
    setEditing(loc);
    setName(loc.name);
    setAddress(loc.address ?? "");
    setDescription(loc.description ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
      };
      if (editing) {
        await apiFetch(`/api/stock-locations/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/stock-locations", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      toast.success(
        editing
          ? "Local de estoque atualizado!"
          : "Local de estoque cadastrado!"
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar local de estoque."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      setError(null);
      await apiFetch(`/api/stock-locations/${deleteTarget.id}`, {
        method: "DELETE",
      });
      toast.success(`Local "${deleteTarget.name}" excluído.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao excluir local de estoque.";
      setError(msg);
      toast.error(msg);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const detailTitle = detailModal
    ? detailModal.kind === "reserved"
      ? `Reservados em Eventos — ${detailModal.location.name}`
      : detailModal.kind === "in_events"
        ? `Alocados em Eventos — ${detailModal.location.name}`
        : detailModal.kind === "loaned_users"
          ? `Emprestados a Usuários — ${detailModal.location.name}`
          : `Cedidos a Empresas — ${detailModal.location.name}`
    : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Locais de Estoque
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Gerencie os estoques da empresa e clique nos status para ver onde os
            equipamentos estão alocados, reservados, emprestados ou cedidos.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Novo Local de Estoque
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar local de estoque por nome ou endereço..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando locais de estoque...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Warehouse className="h-6 w-6" />}
          title="Nenhum local de estoque encontrado"
          description="Adicione seus depósitos ou galpões para vincular aos equipamentos."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Adicionar Local
            </button>
          }
        />
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          {filtered.map((loc) => (
            <div
              key={loc.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50/70"
            >
              {/* Single-line left info + inline conditional status links */}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Warehouse className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      {loc.name}
                    </span>
                    {loc.address && (
                      <span className="ml-2 text-xs text-slate-500">
                        • {loc.address}
                      </span>
                    )}
                    {loc.description && (
                      <span className="ml-2 hidden text-xs text-slate-400 md:inline">
                        — {loc.description}
                      </span>
                    )}
                  </div>
                </div>

                {/* Inline Status Links (shown ONLY when quantity > 0) */}
                <div className="flex flex-wrap items-center gap-2">
                  {loc.reserved_units > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({ location: loc, kind: "reserved" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 transition hover:bg-amber-100 hover:underline"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      {loc.reserved_units} reservado(s)
                    </button>
                  )}

                  {loc.in_events_units > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({ location: loc, kind: "in_events" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200 transition hover:bg-indigo-100 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {loc.in_events_units} em evento(s)
                    </button>
                  )}

                  {loc.loaned_users_units > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({ location: loc, kind: "loaned_users" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 transition hover:bg-violet-100 hover:underline"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {loc.loaned_users_units} emprestado(s)
                    </button>
                  )}

                  {loc.ceded_companies_units > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({
                          location: loc,
                          kind: "ceded_companies",
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200 transition hover:bg-sky-100 hover:underline"
                    >
                      <Handshake className="h-3.5 w-3.5" />
                      {loc.ceded_companies_units} cedido(s)
                    </button>
                  )}
                </div>
              </div>

              {/* Right actions */}
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(loc)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  title="Editar local"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(loc)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  title="Excluir local"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal for clicked status link */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailTitle}
        maxWidth="max-w-xl"
      >
        {detailModal && (
          <div className="space-y-3">
            {(detailModal.kind === "reserved" ||
              detailModal.kind === "in_events") && (
              <>
                {(detailModal.kind === "reserved"
                  ? detailModal.location.reserved_details
                  : detailModal.location.in_events_details
                ).map((item) => (
                  <Link
                    key={item.allocation_id}
                    href={`/eventos/${item.event_id}`}
                    onClick={() => setDetailModal(null)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                      detailModal.kind === "reserved"
                        ? "border-amber-200 bg-amber-50/50 hover:bg-amber-50"
                        : "border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {item.equipment_code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {item.equipment_name}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <CalendarRange className="h-3.5 w-3.5 shrink-0" />
                        Evento:{" "}
                        <strong className="text-slate-900">
                          {item.event_name}
                        </strong>{" "}
                        • Setor: <strong>{item.location_name}</strong>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant={
                          detailModal.kind === "reserved" ? "amber" : "indigo"
                        }
                      >
                        {item.quantity} un.
                      </Badge>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </>
            )}

            {detailModal.kind === "loaned_users" && (
              <>
                {detailModal.location.loaned_users_details.map((item) => (
                  <Link
                    key={item.loan_id}
                    href="/emprestimos-usuarios"
                    onClick={() => setDetailModal(null)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 transition hover:bg-violet-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {item.equipment_code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {item.equipment_name}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <UserCheck className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                        Emprestado para:{" "}
                        <strong className="text-slate-900">
                          {item.borrower_name}
                        </strong>
                        {item.borrower_email ? ` (${item.borrower_email})` : ""}
                      </p>
                      {item.expected_return_date && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Previsão de devolução:{" "}
                          {formatDate(item.expected_return_date)}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="violet">{item.quantity} un.</Badge>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </>
            )}

            {detailModal.kind === "ceded_companies" && (
              <>
                {detailModal.location.ceded_companies_details.map((item) => (
                  <Link
                    key={item.loan_id}
                    href="/emprestimos"
                    onClick={() => setDetailModal(null)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 transition hover:bg-sky-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {item.equipment_code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {item.equipment_name}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                        Cedido para:{" "}
                        <strong className="text-slate-900">
                          {item.borrower_name}
                        </strong>
                      </p>
                      {item.expected_return_date && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Previsão de retorno:{" "}
                          {formatDate(item.expected_return_date)}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="sky">{item.quantity} un.</Badge>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                  </Link>
                ))}
              </>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Stock Location Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar Local de Estoque" : "Novo Local de Estoque"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome do Local *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Galpão Central — Ala Áudio"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Endereço / Referência
            </label>
            <input
              type="text"
              placeholder="Ex: Rua das Indústrias, 450"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Descrição
            </label>
            <textarea
              rows={2}
              placeholder="Capacidade, setor, horários de retirada..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
              disabled={submitting}
            >
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? "Salvando..." : "Salvar Local"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
        onConfirm={confirmDelete}
        title="Excluir Local de Estoque"
        description={`Tem certeza que deseja excluir o local "${deleteTarget?.name}"? Os equipamentos permanecerão no inventário, mas perderão este vínculo.`}
        confirmLabel="Excluir Local"
        variant="danger"
      />
    </div>
  );
}
