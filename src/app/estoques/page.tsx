"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Boxes,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Warehouse,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import type { StockLocationWithStats } from "@/types/domain";

export default function StockLocationsPage() {
  const { permissions } = useSession();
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

  const totals = useMemo(
    () =>
      locations.reduce(
        (acc, loc) => ({
          inStock: acc.inStock + loc.in_stock_units,
          inEvents: acc.inEvents + loc.in_events_units,
          total: acc.total + loc.total_units,
        }),
        { inStock: 0, inEvents: 0, total: 0 }
      ),
    [locations]
  );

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
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar local de estoque."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(loc: StockLocationWithStats) {
    if (!window.confirm(`Excluir o local de estoque "${loc.name}"?`)) return;
    try {
      setError(null);
      await apiFetch(`/api/stock-locations/${loc.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao excluir local de estoque."
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Locais de Estoque
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Visualize os estoques da empresa com a quantidade de dispositivos no
            local e a quantidade em uso em eventos.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Novo Local de Estoque
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Locais Cadastrados
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {loading ? "—" : locations.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Dispositivos nos Locais (Fisicamente)
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">
            {loading ? "—" : totals.inStock}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Dispositivos em Uso em Eventos
          </p>
          <p className="mt-1.5 text-2xl font-bold text-indigo-700">
            {loading ? "—" : totals.inEvents}
          </p>
        </div>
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
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Local de Estoque</th>
                  <th className="px-4 py-3">Dispositivos no Local</th>
                  <th className="px-4 py-3">Usados em Eventos</th>
                  <th className="px-4 py-3">Total Vinculado</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((loc) => (
                  <tr key={loc.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <Warehouse className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            {loc.name}
                          </p>
                          {loc.address && (
                            <p className="mt-0.5 text-xs text-slate-600">
                              {loc.address}
                            </p>
                          )}
                          {loc.description && (
                            <p className="mt-0.5 text-xs text-slate-400">
                              {loc.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge variant="emerald">
                        <Boxes className="h-3 w-3" />
                        {loc.in_stock_units} no local
                      </Badge>
                      {loc.reserved_units > 0 && (
                        <p className="mt-1 text-[11px] text-amber-700">
                          ({loc.reserved_units} reservado(s))
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge
                        variant={loc.in_events_units > 0 ? "indigo" : "slate"}
                      >
                        <MapPin className="h-3 w-3" />
                        {loc.in_events_units} em eventos
                      </Badge>
                      {loc.loaned_out_units > 0 && (
                        <p className="mt-1 text-[11px] text-violet-700">
                          + {loc.loaned_out_units} emprestado(s)
                        </p>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">
                        {loc.total_units} unidade(s)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {loc.equipment_records_count} cadastro(s)
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex justify-end gap-1">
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
                          onClick={() => handleDelete(loc)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          title="Excluir local"
                        >
                          <Trash2 className="h-4 w-4" />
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
    </div>
  );
}
