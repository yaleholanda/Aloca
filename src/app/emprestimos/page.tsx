"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CornerUpLeft,
  Handshake,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { LoanEquipmentModal } from "@/components/equipments/CompanyEquipmentModals";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatDate, formatDateTime } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EnrichedEquipmentLoan } from "@/types/domain";

export default function LoansPage() {
  const { permissions } = useSession();
  const [loans, setLoans] = useState<EnrichedEquipmentLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ loans: EnrichedEquipmentLoan[] }>("/api/loans");
      setLoans(res.loans);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar empréstimos."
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

  if (!permissions.canLoanBetweenCompanies) {
    return (
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6 text-rose-500" />}
        title="Acesso restrito"
        description="Apenas Administradores e Supervisores podem gerenciar empréstimos entre empresas."
      />
    );
  }

  async function handleReturnLoan(loan: EnrichedEquipmentLoan) {
    if (
      !window.confirm(
        `Confirmar a devolução do empréstimo de "${loan.equipment_code} - ${loan.equipment_name}" (${loan.quantity} un.)?`
      )
    ) {
      return;
    }
    try {
      setError(null);
      await apiFetch(`/api/loans/${loan.id}/return`, {
        method: "POST",
        body: JSON.stringify({ notes: "Devolução registrada pelo painel" }),
      });
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao devolver empréstimo."
      );
    }
  }

  const activeLoans = loans.filter((l) => l.status === "active");
  const historyLoans = loans.filter((l) => l.status === "returned");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Empréstimos (Usuários e Empresas)
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Empreste equipamentos temporariamente para usuários ou empresas
            parceiras e acompanhe equipamentos recebidos em empréstimo.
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando empréstimos...
        </div>
      ) : loans.length === 0 ? (
        <EmptyState
          icon={<Handshake className="h-6 w-6" />}
          title="Nenhum empréstimo registrado"
          description="Você pode emprestar equipamentos do seu estoque para outras empresas cadastradas mantendo a propriedade original."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="btn-primary"
            >
              <Plus className="h-4 w-4" />
              Emprestar Equipamento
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
                Nenhum empréstimo em aberto no momento.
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
                          <Badge
                            variant={
                              loan.direction === "incoming"
                                ? "sky"
                                : loan.borrower_type === "user"
                                  ? "violet"
                                  : "amber"
                            }
                          >
                            {loan.direction === "incoming" ? (
                              <>
                                <ArrowDownLeft className="h-3 w-3" /> Recebido
                              </>
                            ) : loan.borrower_type === "user" ? (
                              <>
                                <ArrowUpRight className="h-3 w-3" /> Para
                                Usuário
                              </>
                            ) : (
                              <>
                                <ArrowUpRight className="h-3 w-3" /> Para
                                Empresa
                              </>
                            )}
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
                        {loan.direction === "outgoing" ? (
                          <>
                            {loan.borrower_type === "user"
                              ? "Emprestado para o usuário: "
                              : "Emprestado para a empresa: "}
                            <strong className="text-slate-900">
                              {loan.borrower_display_name}
                            </strong>
                          </>
                        ) : (
                          <>
                            Proprietário:{" "}
                            <strong className="text-slate-900">
                              {loan.owner_company_name}
                            </strong>
                          </>
                        )}
                      </p>
                      <p>
                        Saída: {formatDateTime(loan.created_at)}
                        {loan.expected_return_date
                          ? ` • Previsão de retorno: ${formatDate(loan.expected_return_date)}`
                          : ""}
                      </p>
                      <p>Responsável: {loan.loaned_by}</p>
                      {loan.notes && (
                        <p className="text-slate-500">Obs.: {loan.notes}</p>
                      )}
                    </div>

                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={() => handleReturnLoan(loan)}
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
                        <th className="px-4 py-3">Direção / Empresa</th>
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
                          <td className="px-4 py-3 text-slate-600">
                            {l.direction === "outgoing"
                              ? l.borrower_type === "user"
                                ? `Emprestado p/ usuário ${l.borrower_display_name}`
                                : `Enviado p/ empresa ${l.borrower_display_name}`
                              : `Recebido de ${l.owner_company_name}`}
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
        onClose={() => setCreateOpen(false)}
        onCompleted={load}
      />
    </div>
  );
}
