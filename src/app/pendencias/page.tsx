"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CornerUpLeft,
  Handshake,
  MapPin,
  Search,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { ReturnAllocationModal } from "@/components/events/AllocationActionModals";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { prefetchUrl, useCachedQuery } from "@/lib/client-cache";
import {
  ALLOCATION_STATUS_LABELS,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type {
  EnrichedAllocation,
  PendenciesData,
  PendingLoanItem,
} from "@/types/domain";

type PendencyTab = "all" | "events" | "user_loans" | "company_loans" | "overdue";

export default function PendenciesPage() {
  const { permissions } = useSession();
  const toast = useToast();
  const canSeeLoans = permissions.canLoanBetweenCompanies;

  const {
    data,
    loading,
    error,
    setError,
    reload: load,
  } = useCachedQuery<PendenciesData>("/api/pendencies", {
    errorMessage: "Erro ao carregar pendências de devolução.",
  });

  const [tab, setTab] = useState<PendencyTab>("all");
  const [search, setSearch] = useState("");

  // Quick action modals
  const [returnAllocTarget, setReturnAllocTarget] =
    useState<EnrichedAllocation | null>(null);
  const [cancelReserveTarget, setCancelReserveTarget] =
    useState<EnrichedAllocation | null>(null);
  const [returnLoanTarget, setReturnLoanTarget] =
    useState<PendingLoanItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const eventReturns = useMemo(() => data?.event_returns ?? [], [data]);
  const userLoans = useMemo(() => data?.user_loans ?? [], [data]);
  const companyLoans = useMemo(() => data?.company_loans ?? [], [data]);
  const summary = data?.summary;

  const q = search.trim().toLowerCase();

  const filteredEventReturns = useMemo(() => {
    if (tab === "user_loans" || tab === "company_loans") return [];
    return eventReturns.filter((a) => {
      if (!q) return true;
      return (
        a.equipment.code.toLowerCase().includes(q) ||
        a.equipment.name.toLowerCase().includes(q) ||
        a.event.name.toLowerCase().includes(q) ||
        a.location.name.toLowerCase().includes(q)
      );
    });
  }, [eventReturns, tab, q]);

  const filteredUserLoans = useMemo(() => {
    if (!canSeeLoans || tab === "events" || tab === "company_loans") return [];
    return userLoans.filter((l) => {
      if (tab === "overdue" && !l.is_overdue) return false;
      if (!q) return true;
      return (
        l.equipment_code.toLowerCase().includes(q) ||
        l.equipment_name.toLowerCase().includes(q) ||
        l.borrower_display_name.toLowerCase().includes(q) ||
        (l.borrower_user_email ?? "").toLowerCase().includes(q)
      );
    });
  }, [userLoans, canSeeLoans, tab, q]);

  const filteredCompanyLoans = useMemo(() => {
    if (!canSeeLoans || tab === "events" || tab === "user_loans") return [];
    return companyLoans.filter((l) => {
      if (tab === "overdue" && !l.is_overdue) return false;
      if (!q) return true;
      return (
        l.equipment_code.toLowerCase().includes(q) ||
        l.equipment_name.toLowerCase().includes(q) ||
        l.borrower_display_name.toLowerCase().includes(q) ||
        l.owner_company_name.toLowerCase().includes(q)
      );
    });
  }, [companyLoans, canSeeLoans, tab, q]);

  const totalFilteredCount =
    filteredEventReturns.length +
    filteredUserLoans.length +
    filteredCompanyLoans.length;

  async function confirmCancelReservation() {
    if (!cancelReserveTarget) return;
    setActionLoading(true);
    try {
      setError(null);
      await apiFetch(`/api/allocations/${cancelReserveTarget.id}`, {
        method: "DELETE",
      });
      toast.success(
        `Reserva de ${cancelReserveTarget.equipment.code} cancelada e estoque liberado.`
      );
      setCancelReserveTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao cancelar reserva.";
      setError(msg);
      toast.error(msg);
      setCancelReserveTarget(null);
    } finally {
      setActionLoading(false);
    }
  }

  async function confirmReturnLoan() {
    if (!returnLoanTarget) return;
    setActionLoading(true);
    try {
      setError(null);
      const isUser = returnLoanTarget.borrower_type === "user";
      await apiFetch(`/api/loans/${returnLoanTarget.id}/return`, {
        method: "POST",
        body: JSON.stringify({
          notes: isUser
            ? `Devolução recebida de ${returnLoanTarget.borrower_display_name} via Pendências`
            : "Devolução de cessão registrada via Pendências",
        }),
      });
      toast.success(
        isUser
          ? `Devolução de empréstimo confirmada (${returnLoanTarget.equipment_code}).`
          : `Devolução de cessão confirmada (${returnLoanTarget.equipment_code}).`
      );
      setReturnLoanTarget(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao registrar devolução.";
      setError(msg);
      toast.error(msg);
      setReturnLoanTarget(null);
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Pendências de Devolução
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {canSeeLoans
              ? "Central única com todos os equipamentos aguardando recolha de eventos concluídos, devolução de empréstimos e retorno de cessões."
              : "Equipamentos de eventos concluídos que aguardam conferência e recolhimento."}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Summary KPI Cards (clickable filters) */}
      <div
        className={`grid grid-cols-2 gap-4 ${
          canSeeLoans ? "lg:grid-cols-5" : "lg:grid-cols-2"
        }`}
      >
        <button
          type="button"
          onClick={() => setTab("all")}
          className={`rounded-2xl border p-4 text-left shadow-2xs transition ${
            tab === "all"
              ? "border-indigo-400 bg-indigo-50/40 ring-1 ring-indigo-200"
              : "border-slate-200 bg-white hover:border-indigo-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Pendente
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900">
            {loading ? "—" : summary?.total_units ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {loading ? "..." : `${summary?.total_items ?? 0} registro(s)`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab("events")}
          className={`rounded-2xl border p-4 text-left shadow-2xs transition ${
            tab === "events"
              ? "border-amber-400 bg-amber-50/50 ring-1 ring-amber-200"
              : "border-slate-200 bg-white hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Recolha de Eventos
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <CalendarRange className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-amber-700">
            {loading ? "—" : summary?.event_units ?? 0}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {loading ? "..." : `${summary?.event_items ?? 0} item(ns) pendente(s)`}
          </p>
        </button>

        {canSeeLoans && (
          <>
            <button
              type="button"
              onClick={() => setTab("user_loans")}
              className={`rounded-2xl border p-4 text-left shadow-2xs transition ${
                tab === "user_loans"
                  ? "border-sky-400 bg-sky-50/50 ring-1 ring-sky-200"
                  : "border-slate-200 bg-white hover:border-sky-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Empréstimos (Usuários)
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                  <UserCheck className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-sky-700">
                {loading ? "—" : summary?.user_loan_units ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {loading
                  ? "..."
                  : `${summary?.user_loan_items ?? 0} empréstimo(s) ativo(s)`}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab("company_loans")}
              className={`rounded-2xl border p-4 text-left shadow-2xs transition ${
                tab === "company_loans"
                  ? "border-violet-400 bg-violet-50/50 ring-1 ring-violet-200"
                  : "border-slate-200 bg-white hover:border-violet-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Cessões (Empresas)
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                  <Handshake className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-violet-700">
                {loading ? "—" : summary?.company_loan_units ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {loading
                  ? "..."
                  : `${summary?.company_loan_items ?? 0} cessão(ões) ativa(s)`}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab("overdue")}
              className={`col-span-2 rounded-2xl border p-4 text-left shadow-2xs transition lg:col-span-1 ${
                tab === "overdue"
                  ? "border-rose-400 bg-rose-50/50 ring-1 ring-rose-200"
                  : "border-slate-200 bg-white hover:border-rose-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  Ação Imediata / Atraso
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-bold text-rose-700">
                {loading ? "—" : summary?.overdue_items ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Eventos encerrados ou vencidos
              </p>
            </button>
          </>
        )}
      </div>

      {/* Search & Quick Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por código, equipamento, evento, local, usuário ou empresa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
        {tab !== "all" && (
          <button
            type="button"
            onClick={() => setTab("all")}
            className="btn-secondary shrink-0 text-xs"
          >
            Mostrar todas as pendências
          </button>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Carregando pendências de devolução...
        </div>
      ) : totalFilteredCount === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6 w-6 text-emerald-600" />}
          title={
            summary?.total_items === 0
              ? "Nenhuma pendência de devolução!"
              : "Nenhuma pendência encontrada neste filtro"
          }
          description={
            summary?.total_items === 0
              ? "Todos os equipamentos de eventos concluídos, empréstimos e cessões já foram devolvidos e conferidos."
              : "Tente limpar a busca ou alternar para outro grupo de pendências."
          }
        />
      ) : (
        <div className="space-y-6">
          {/* 1. Eventos Concluídos — Aguardando Recolha */}
          {filteredEventReturns.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <CalendarRange className="h-4 w-4 text-amber-700" />
                  <h2 className="text-sm font-semibold text-amber-950">
                    Eventos Concluídos — Aguardando Recolha
                  </h2>
                  <Badge variant="amber">
                    {filteredEventReturns.reduce((s, a) => s + a.quantity, 0)}{" "}
                    un.
                  </Badge>
                </div>
                <span className="text-xs text-amber-900">
                  Eventos encerrados com equipamentos ainda pendentes em campo
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredEventReturns.map((alloc) => (
                  <div
                    key={alloc.id}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                          {alloc.equipment.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {alloc.equipment.name}
                        </span>
                        <Badge
                          variant={
                            alloc.status === "reserved" ? "amber" : "indigo"
                          }
                        >
                          {ALLOCATION_STATUS_LABELS[alloc.status]} •{" "}
                          {alloc.quantity} un.
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <Link
                          href={`/eventos/${alloc.event.id}`}
                          onMouseEnter={() =>
                            prefetchUrl(`/api/events/${alloc.event.id}`)
                          }
                          className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                        >
                          <CalendarRange className="h-3.5 w-3.5" />
                          {alloc.event.name}
                        </Link>
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <MapPin className="h-3.5 w-3.5" />
                          {alloc.location.name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          Encerrado em {formatDateTime(alloc.event.end_date)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {alloc.status === "allocated" &&
                        permissions.canCheckInPostEvent && (
                          <button
                            type="button"
                            onClick={() => setReturnAllocTarget(alloc)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            Conferir / Recolher
                          </button>
                        )}
                      {alloc.status === "reserved" && permissions.canReserve && (
                        <button
                          type="button"
                          onClick={() => setCancelReserveTarget(alloc)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Cancelar Reserva
                        </button>
                      )}
                      <Link
                        href={`/eventos/${alloc.event.id}`}
                        onMouseEnter={() =>
                          prefetchUrl(`/api/events/${alloc.event.id}`)
                        }
                        className="btn-secondary text-xs"
                      >
                        Abrir Evento
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. Empréstimos para Usuários — Aguardando Devolução */}
          {filteredUserLoans.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200/80 bg-sky-50/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-sky-700" />
                  <h2 className="text-sm font-semibold text-sky-950">
                    Empréstimos para Usuários — Aguardando Devolução
                  </h2>
                  <Badge variant="sky">
                    {filteredUserLoans.reduce((s, l) => s + l.quantity, 0)} un.
                  </Badge>
                </div>
                <Link
                  href="/emprestimos-usuarios"
                  className="text-xs font-semibold text-sky-700 hover:underline"
                >
                  Abrir tela de Empréstimos →
                </Link>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredUserLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                          {loan.equipment_code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {loan.equipment_name}
                        </span>
                        <Badge variant="sky">{loan.quantity} un.</Badge>
                        {loan.is_overdue && (
                          <Badge variant="rose">
                            <AlertTriangle className="h-3 w-3" />
                            Em atraso
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span>
                          Com: <strong>{loan.borrower_display_name}</strong>
                          {loan.borrower_user_email
                            ? ` (${loan.borrower_user_email})`
                            : ""}
                        </span>
                        <span className="text-slate-500">
                          Saída: {formatDateTime(loan.created_at)}
                        </span>
                        {loan.expected_return_date && (
                          <span
                            className={
                              loan.is_overdue
                                ? "font-semibold text-rose-700"
                                : "text-slate-600"
                            }
                          >
                            Previsão: {formatDate(loan.expected_return_date)}
                          </span>
                        )}
                      </div>
                      {loan.notes && (
                        <p className="text-xs text-slate-500">{loan.notes}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReturnLoanTarget(loan)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" />
                        Registrar Devolução
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Cessões entre Empresas — Aguardando Devolução */}
          {filteredCompanyLoans.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-violet-200/80 bg-violet-50/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Handshake className="h-4 w-4 text-violet-700" />
                  <h2 className="text-sm font-semibold text-violet-950">
                    Cessões entre Empresas — Aguardando Devolução
                  </h2>
                  <Badge variant="violet">
                    {filteredCompanyLoans.reduce((s, l) => s + l.quantity, 0)}{" "}
                    un.
                  </Badge>
                </div>
                <Link
                  href="/emprestimos"
                  className="text-xs font-semibold text-violet-700 hover:underline"
                >
                  Abrir tela de Cessão →
                </Link>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredCompanyLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                          {loan.equipment_code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">
                          {loan.equipment_name}
                        </span>
                        {loan.direction === "outgoing" ? (
                          <Badge variant="amber">
                            <ArrowUpRight className="h-3 w-3" />
                            Cedido • {loan.quantity} un.
                          </Badge>
                        ) : (
                          <Badge variant="violet">
                            <ArrowDownLeft className="h-3 w-3" />
                            Recebido • {loan.quantity} un.
                          </Badge>
                        )}
                        {loan.is_overdue && (
                          <Badge variant="rose">
                            <AlertTriangle className="h-3 w-3" />
                            Em atraso
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span>
                          {loan.direction === "outgoing" ? (
                            <>
                              Para: <strong>{loan.borrower_display_name}</strong>
                            </>
                          ) : (
                            <>
                              Devolver para:{" "}
                              <strong>{loan.owner_company_name}</strong>
                            </>
                          )}
                        </span>
                        <span className="text-slate-500">
                          Data: {formatDateTime(loan.created_at)}
                        </span>
                        {loan.expected_return_date && (
                          <span
                            className={
                              loan.is_overdue
                                ? "font-semibold text-rose-700"
                                : "text-slate-600"
                            }
                          >
                            Previsão: {formatDate(loan.expected_return_date)}
                          </span>
                        )}
                      </div>
                      {loan.notes && (
                        <p className="text-xs text-slate-500">{loan.notes}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReturnLoanTarget(loan)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
                      >
                        <CornerUpLeft className="h-3.5 w-3.5" />
                        Registrar Devolução
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Modal de Conferência e Recolha de Evento */}
      <ReturnAllocationModal
        allocation={returnAllocTarget}
        onClose={() => setReturnAllocTarget(null)}
        onCompleted={() => {
          toast.success("Equipamento conferido e recolhido com sucesso!");
          load();
        }}
      />

      {/* Confirmação de Cancelamento de Reserva em Evento Concluído */}
      <ConfirmDialog
        open={Boolean(cancelReserveTarget)}
        onClose={() => setCancelReserveTarget(null)}
        loading={actionLoading}
        onConfirm={confirmCancelReservation}
        title="Cancelar Reserva Pendente"
        description={
          cancelReserveTarget
            ? `Deseja cancelar a reserva de "${cancelReserveTarget.equipment.code} - ${cancelReserveTarget.equipment.name}" (${cancelReserveTarget.quantity} un.) no evento concluído "${cancelReserveTarget.event.name}"? As unidades voltarão a ficar disponíveis.`
            : ""
        }
        confirmLabel="Cancelar Reserva"
        variant="danger"
      />

      {/* Confirmação de Devolução de Empréstimo / Cessão */}
      <ConfirmDialog
        open={Boolean(returnLoanTarget)}
        onClose={() => setReturnLoanTarget(null)}
        loading={actionLoading}
        onConfirm={confirmReturnLoan}
        title={
          returnLoanTarget?.borrower_type === "user"
            ? "Confirmar Devolução de Empréstimo"
            : "Confirmar Devolução de Cessão"
        }
        description={
          returnLoanTarget
            ? returnLoanTarget.borrower_type === "user"
              ? `Confirmar o recebimento de "${returnLoanTarget.equipment_code} - ${returnLoanTarget.equipment_name}" (${returnLoanTarget.quantity} un.) devolvido por ${returnLoanTarget.borrower_display_name}?`
              : `Confirmar a devolução da cessão de "${returnLoanTarget.equipment_code} - ${returnLoanTarget.equipment_name}" (${returnLoanTarget.quantity} un.) entre ${returnLoanTarget.owner_company_name} e ${returnLoanTarget.borrower_display_name}?`
            : ""
        }
        confirmLabel="Confirmar Devolução"
        variant="primary"
      />
    </div>
  );
}
