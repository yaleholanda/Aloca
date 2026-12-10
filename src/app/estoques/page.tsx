"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, ShieldAlert, Trash2, Warehouse } from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import type { StockLocation } from "@/types/domain";

export default function StockLocationsPage() {
  const { permissions } = useSession();
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StockLocation | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ stock_locations: StockLocation[] }>(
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

  function openEdit(loc: StockLocation) {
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

  async function handleDelete(loc: StockLocation) {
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
            Cadastre galpões, racks, salas técnicas e bases físicas onde ficam os
            equipamentos desta empresa.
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando locais de estoque...
        </div>
      ) : locations.length === 0 ? (
        <EmptyState
          icon={<Warehouse className="h-6 w-6" />}
          title="Nenhum local de estoque cadastrado"
          description="Adicione seus depósitos ou galpões para vincular aos equipamentos."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Adicionar Local
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => (
            <div
              key={loc.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Warehouse className="h-4 w-4" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {loc.name}
                  </h2>
                </div>
                {loc.address && (
                  <p className="mt-2.5 text-xs font-medium text-slate-700">
                    {loc.address}
                  </p>
                )}
                {loc.description && (
                  <p className="mt-1 text-xs text-slate-500">
                    {loc.description}
                  </p>
                )}
              </div>
              <div className="mt-4 flex justify-end gap-1 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(loc)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  title="Editar"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(loc)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                  title="Excluir"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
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
