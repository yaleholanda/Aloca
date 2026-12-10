"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CornerUpLeft,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { LoanEquipmentModal } from "@/components/equipments/CompanyEquipmentModals";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EnrichedEquipmentLoan } from "@/types/domain";

export default function UserLoansPage() {
  const { permissions } = useSession();
  const toast = useToast();
  const [loans, setLoans] = useState<EnrichedEquipmentLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [returnConfirm, setReturnConfirm] =
    useState<EnrichedEquipmentLoan | null>(null);
  const [returning, setReturning] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ loans: EnrichedEquipmentLoan[] }>("/api/loans");
      setLoans(res.loans.filter((l) => l.borrower_type === "user"));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro ao carregar empréstimos para usuários."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (permissions.canLoanBetweenCompanies) {
      load();
    } else {
      setLoading(false);
    }
  }, [load, permissions.canLoanBetweenCompanies]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return loans;
    return loans.filter(
      (l) =>
        l.equipment_code.toLowerCase().includes(q) ||
        l.equipment_name.toLowerCase().includes(q) ||
        l.borrower_display_name.toLowerCase().includes(q)
    );
  }, [loans, search]);

  if (!permissions.canLoanBetweenCompanies) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
        title="Acesso restrito"
        description="Apenas Administradores e Supervisores podem registrar e gerenciar empréstimos para usuários."
      />
    );
  }

  async function confirmReturnLoan() {
    if (!returnConfirm) return;
    setReturning(true);
    try {
      setError(null);
      await apiFetch(`/api/loans/${returnConfirm.id}/return`, {
        method: "POST",
        body: JSON.stringify({
          notes: `Devolução recebida de ${returnConfirm.borrower_display_name}`,
        }),
      });
      toast.success(
        `Devolução registrada (${returnConfirm.equipment_code}) e estoque liberado.`
      );
      setReturnConfirm(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao registrar devolução.";
      setError(msg);
      toast.error(msg);
      setReturnConfirm(null);
    } finally {
      setReturning(false);
    }
  }

  const activeLoans = filteredLoans.filter((l) => l.status === "active");
  const historyLoans = filteredLoans.filter((l) => l.status === "returned");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Empréstimo
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Controle os equipamentos emprestados diretamente a colaboradores da
            empresa ou responsáveis externos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" />
          Novo Empréstimo
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loans.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por código, equipamento ou pessoa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-9"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando empréstimos para usuários...
        </div>
      ) : loans.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="h-6 w-6" />}
          title="Nenhum empréstimo para usuário registrado"
          description="Empreste equipamentos diretamente a um colaborador cadastrado ou pessoa externa e acompanhe o prazo de devolução."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Emprestar para Usuário
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Empréstimos Ativos ({activeLoans.length})
            </h2>
            {activeLoans.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                Nenhum equipamento emprestado para usuários em aberto no momento.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {activeLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="violet">
                            <UserCheck className="h-3 w-3" /> Usuário
                          </Badge>
                          <span className="font-mono text-xs font-semibold text-indigo-700">
                            {loan.equipment_code}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-slate-900">
                          {loan.equipment_name} ({loan.quantity} un.)
                        </p>
                      </div>
                      <Badge variant="indigo">Em andamento</Badge>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p>
                        Emprestado para:{" "}
                        <strong className="text-slate-900">
                          {loan.borrower_display_name}
                        </strong>
                      </p>
                      <p>
                        Retirada: {formatDateTime(loan.created_at)}
                        {loan.expected_return_date
                          ? ` • Previsão de devolução: ${formatDate(loan.expected_return_date)}`
                          : ""}
                      </p>
                      <p>Autorizado por: {loan.loaned_by}</p>
                      {loan.notes && (
                        <p className="text-slate-500">Obs.: {loan.notes}</p>
                      )}
                    </div>

                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setReturnConfirm(loan)}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" />
                        Registrar Devolução
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {historyLoans.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Empréstimos Devolvidos ({historyLoans.length})
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Equipamento</th>
                        <th className="px-4 py-3">Usuário</th>
                        <th className="px-4 py-3">Qtd.</th>
                        <th className="px-4 py-3">Devolvido em</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {historyLoans.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-indigo-700">
                              {l.equipment_code}
                            </span>{" "}
                            <span className="font-medium text-slate-900">
                              {l.equipment_name}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {l.borrower_display_name}
                          </td>
                          <td className="px-4 py-3 font-semibold">
                            {l.quantity} un.
                          </td>
                          <td className="px-4 py-3 text-slate-500">
                            {formatDateTime(l.returned_at)} ({l.returned_by})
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

      <LoanEquipmentModal
        open={createOpen}
        lockedBorrowerType="user"
        onClose={() => setCreateOpen(false)}
        onCompleted={() => {
          toast.success("Empréstimo registrado com sucesso!");
          load();
        }}
      />

      <ConfirmDialog
        open={Boolean(returnConfirm)}
        onClose={() => setReturnConfirm(null)}
        loading={returning}
        onConfirm={confirmReturnLoan}
        title="Confirmar Devolução de Empréstimo"
        description={`Confirmar que "${returnConfirm?.equipment_code} - ${returnConfirm?.equipment_name}" (${returnConfirm?.quantity} un.) foi devolvido por ${returnConfirm?.borrower_display_name}?`}
        confirmLabel="Confirmar Devolução"
        variant="primary"
      />
    </div>
  );
}
