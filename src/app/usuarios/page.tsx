"use client";

import { useCallback, useEffect, useState } from "react";
import { Crown, Pencil, Plus, ShieldAlert, Trash2, UserPlus } from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  isSuperAdminEmail,
} from "@/lib/auth/permissions";
import { apiFetch } from "@/lib/http";
import type { CompanyMember, MemberStatus, UserRole } from "@/types/domain";

const STATUS_LABELS: Record<MemberStatus, string> = {
  active: "Ativo",
  invited: "Aguardando 1º login",
  inactive: "Inativo",
};

export default function UsersPage() {
  const { session, permissions } = useSession();
  const toast = useToast();
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CompanyMember | null>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<UserRole>("operator");
  const [status, setStatus] = useState<MemberStatus>("active");
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CompanyMember | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ members: CompanyMember[] }>("/api/members");
      setMembers(res.members);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar usuários."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (permissions.canManageUsers) {
      load();
    } else {
      setLoading(false);
    }
  }, [load, permissions.canManageUsers]);

  if (!permissions.canManageUsers) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
        title="Acesso restrito a Administradores"
        description="Somente o Administrador da empresa pode cadastrar usuários e definir perfis de acesso."
      />
    );
  }

  function openCreate() {
    setEditing(null);
    setEmail("");
    setFullName("");
    setRole("operator");
    setStatus("invited");
    setModalOpen(true);
  }

  function openEdit(m: CompanyMember) {
    setEditing(m);
    setEmail(m.email);
    setFullName(m.full_name);
    setRole(m.role);
    setStatus(m.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editing) {
        await apiFetch(`/api/members/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            full_name: fullName.trim(),
            role,
            status,
          }),
        });
      } else {
        await apiFetch("/api/members", {
          method: "POST",
          body: JSON.stringify({
            email: email.trim(),
            full_name: fullName.trim(),
            role,
          }),
        });
      }
      setModalOpen(false);
      toast.success(
        editing
          ? "Usuário atualizado com sucesso!"
          : "Usuário cadastrado! O acesso será ativado no 1º login com Google."
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar usuário.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      setError(null);
      await apiFetch(`/api/members/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`Acesso de ${deleteTarget.full_name} removido.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao remover usuário.";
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
            Usuários e Perfis ({session?.activeCompany?.name})
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Cadastre o e-mail Google Workspace ou corporativo do colaborador. No
            primeiro login com Google, o acesso é ativado automaticamente.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <UserPlus className="h-4 w-4" />
          Novo Usuário
        </button>
      </div>

      {/* Role Permissions Legend */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(["admin", "supervisor", "operator"] as UserRole[]).map((r) => (
          <div
            key={r}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
          >
            <Badge
              variant={
                r === "admin" ? "indigo" : r === "supervisor" ? "sky" : "emerald"
              }
            >
              {ROLE_LABELS[r]}
            </Badge>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {ROLE_DESCRIPTIONS[r]}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando usuários...
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Usuário</th>
                  <th className="px-4 py-3">Perfil</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => {
                  const isSuper = isSuperAdminEmail(m.email);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">
                            {m.full_name}
                          </p>
                          {isSuper && (
                            <Badge variant="amber">
                              <Crown className="h-3 w-3" />
                              Super
                            </Badge>
                          )}
                        </div>
                        <p className="font-mono text-xs text-slate-500">
                          {m.email}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={
                            m.role === "admin"
                              ? "indigo"
                              : m.role === "supervisor"
                                ? "sky"
                                : "emerald"
                          }
                        >
                          {ROLE_LABELS[m.role]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant={
                            m.status === "active"
                              ? "emerald"
                              : m.status === "invited"
                                ? "amber"
                                : "rose"
                          }
                        >
                          {STATUS_LABELS[m.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            title={
                              isSuper
                                ? "Editar nome (Usuário Super protegido)"
                                : "Editar perfil"
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {!isSuper && m.user_id !== session?.user.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(m)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              title="Remover acesso"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar Usuário" : "Cadastrar Usuário na Empresa"}
        description="Basta informar o e-mail Google do colaborador; assim que ele entrar com o Google, terá acesso automático com o perfil escolhido."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome Completo *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Carla Souza"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              E-mail (Google Workspace / Gmail) *
            </label>
            <input
              type="email"
              required
              disabled={Boolean(editing)}
              placeholder="colaborador@empresa.com.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Perfil de Acesso *
            </label>
            <select
              value={role}
              disabled={Boolean(editing && isSuperAdminEmail(editing.email))}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="input-field"
            >
              <option value="admin">Administrador (Acesso total)</option>
              <option value="supervisor">
                Supervisor (Operação sem exclusões/baixas)
              </option>
              <option value="operator">
                Operador (Visualizar reservados/alocados e conferir pós-evento)
              </option>
            </select>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {editing && isSuperAdminEmail(editing.email)
                ? "Usuário Super protegido: o nível de acesso não pode ser alterado."
                : ROLE_DESCRIPTIONS[role]}
            </p>
          </div>

          {editing && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Status do Acesso
              </label>
              <select
                value={status}
                disabled={isSuperAdminEmail(editing.email)}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="input-field"
              >
                <option value="active">Ativo</option>
                <option value="invited">Aguardando 1º login</option>
                {!isSuperAdminEmail(editing.email) && (
                  <option value="inactive">Inativo (Bloqueado)</option>
                )}
              </select>
              {isSuperAdminEmail(editing.email) && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Usuário Super não pode ser inativado nem excluído.
                </p>
              )}
            </div>
          )}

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
              <Plus className="h-4 w-4" />
              {submitting ? "Salvando..." : editing ? "Salvar" : "Cadastrar"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        loading={deleting}
        onConfirm={confirmDelete}
        title="Remover Acesso do Usuário"
        description={`Tem certeza que deseja remover "${deleteTarget?.full_name}" (${deleteTarget?.email}) desta empresa? Ele perderá o acesso imediatamente.`}
        confirmLabel="Remover Acesso"
        variant="danger"
      />
    </div>
  );
}
