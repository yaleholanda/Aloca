"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRightLeft,
  Building2,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { Company } from "@/types/domain";

export default function CompaniesPage() {
  const { session, permissions, switchCompany } = useSession();
  const toast = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [name, setName] = useState("");
  const [document, setDocument] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ companies: Company[] }>("/api/companies");
      setCompanies(res.companies);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar empresas."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (permissions.canManageCompanies) {
      load();
    } else {
      setLoading(false);
    }
  }, [load, permissions.canManageCompanies]);

  if (!permissions.canManageCompanies) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
        title="Acesso restrito a Administradores"
        description="Apenas usuários com perfil Administrador podem cadastrar ou gerenciar empresas."
      />
    );
  }

  function openCreate() {
    setEditing(null);
    setName("");
    setDocument("");
    setModalOpen(true);
  }

  function openEdit(c: Company) {
    setEditing(c);
    setName(c.name);
    setDocument(c.document ?? "");
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editing) {
        await apiFetch(`/api/companies/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: name.trim(),
            document: document.trim() || null,
          }),
        });
      } else {
        await apiFetch("/api/companies", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            document: document.trim() || null,
          }),
        });
      }
      setModalOpen(false);
      await load();
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar empresa.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      setError(null);
      await apiFetch(`/api/companies/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`Empresa "${deleteTarget.name}" excluída.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao excluir empresa.";
      setError(msg);
      toast.error(msg);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const myCompanyIds = new Set(
    (session?.memberships ?? []).map((m) => m.company_id)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Empresas
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Cadastre empresas do grupo ou unidades operacionais. Cada empresa
            mantém inventário, eventos e usuários isolados.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Nova Empresa
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando empresas...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {companies.map((c) => {
            const isActive = session?.activeCompany?.id === c.id;
            const isMember = myCompanyIds.has(c.id);
            return (
              <div
                key={c.id}
                className={`rounded-2xl border bg-white p-5 shadow-2xs ${
                  isActive ? "border-indigo-400 ring-1 ring-indigo-200" : "border-slate-200"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-semibold text-slate-900">
                          {c.name}
                        </h2>
                        {isActive && <Badge variant="emerald">Ativa</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {c.document ? `Doc.: ${c.document}` : "Sem documento"} •
                        Criada em {formatDate(c.created_at)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
                  <div className="flex gap-1">
                    {isMember && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Editar empresa"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Excluir empresa"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {isMember && !isActive && (
                    <button
                      type="button"
                      onClick={() => switchCompany(c.id)}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Acessar Empresa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar Empresa" : "Nova Empresa"}
        description="Um local de estoque 'Depósito Central' é criado automaticamente para novas empresas."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome da Empresa *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Filial São Paulo Eventos"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              CNPJ / Documento
            </label>
            <input
              type="text"
              placeholder="00.000.000/0001-00"
              value={document}
              onChange={(e) => setDocument(e.target.value)}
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
              {submitting ? "Salvando..." : "Salvar Empresa"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
        onConfirm={confirmDelete}
        title="Excluir Empresa"
        description={`Tem certeza que deseja excluir "${deleteTarget?.name}" e todos os equipamentos, eventos e usuários associados a ela? Esta ação é irreversível.`}
        confirmLabel="Excluir Empresa"
        variant="danger"
      />
    </div>
  );
}
