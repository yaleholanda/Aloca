"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  ArchiveX,
  ArrowLeftRight,
  BookmarkCheck,
  Boxes,
  CheckCircle2,
  Eye,
  Handshake,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import {
  LoanEquipmentModal,
  TransferCompanyModal,
} from "@/components/equipments/CompanyEquipmentModals";
import { EquipmentDetailDrawer } from "@/components/equipments/EquipmentDetailDrawer";
import { EquipmentFormModal } from "@/components/equipments/EquipmentFormModal";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/ToastProvider";
import { useCachedQuery } from "@/lib/client-cache";
import {
  ALLOCATION_STATUS_LABELS,
  EQUIPMENT_STATUS_LABELS,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import {
  EQUIPMENT_CATEGORIES,
  type EquipmentStatus,
  type EquipmentWithAvailability,
  type TrackingType,
} from "@/types/domain";

function statusVariant(status: EquipmentStatus) {
  if (status === "available") return "emerald" as const;
  if (status === "maintenance") return "amber" as const;
  return "rose" as const;
}

type EquipmentViewFilter =
  | "all"
  | "inventario"
  | "reservados"
  | "em_eventos"
  | "emprestados"
  | "disponiveis";

const VALID_VIEWS = new Set<EquipmentViewFilter>([
  "all",
  "inventario",
  "reservados",
  "em_eventos",
  "emprestados",
  "disponiveis",
]);

function parseViewFilter(raw: string | null): EquipmentViewFilter {
  if (raw && VALID_VIEWS.has(raw as EquipmentViewFilter)) {
    return raw as EquipmentViewFilter;
  }
  return "all";
}

function EquipmentsPageContent() {
  const { session, permissions } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const isOperator = session?.activeRole === "operator";
  const viewFilter = parseViewFilter(searchParams.get("visao"));

  function setViewFilter(next: EquipmentViewFilter) {
    if (next === "all") {
      router.replace("/equipamentos", { scroll: false });
    } else {
      router.replace(`/equipamentos?visao=${next}`, { scroll: false });
    }
  }

  const {
    data: eqRes,
    loading,
    error,
    setError,
    reload: load,
  } = useCachedQuery<{ equipments: EquipmentWithAvailability[] }>(
    "/api/equipments",
    { errorMessage: "Erro ao carregar equipamentos." }
  );
  const equipments = useMemo(() => eqRes?.equipments ?? [], [eqRes]);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | TrackingType>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | EquipmentStatus>(
    "all"
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EquipmentWithAvailability | null>(null);
  const [drawerEquipmentId, setDrawerEquipmentId] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] =
    useState<EquipmentWithAvailability | null>(null);
  const [loanTarget, setLoanTarget] =
    useState<EquipmentWithAvailability | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "retire" | "delete";
    eq: EquipmentWithAvailability;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const viewCounts = useMemo(() => {
    const inventario = equipments.filter(
      (eq) => !eq.is_borrowed && eq.status !== "retired"
    );
    const reservados = equipments.filter((eq) => eq.reserved_quantity > 0);
    const emEventos = equipments.filter((eq) => eq.allocated_quantity > 0);
    const emprestados = equipments.filter(
      (eq) => !eq.is_borrowed && eq.loaned_out_quantity > 0
    );
    const disponiveis = equipments.filter(
      (eq) =>
        !eq.is_borrowed &&
        eq.status === "available" &&
        eq.available_quantity > 0
    );
    return {
      all: equipments.length,
      inventario: inventario.reduce((s, e) => s + e.total_quantity, 0),
      reservados: reservados.reduce((s, e) => s + e.reserved_quantity, 0),
      em_eventos: emEventos.reduce((s, e) => s + e.allocated_quantity, 0),
      emprestados: emprestados.reduce((s, e) => s + e.loaned_out_quantity, 0),
      disponiveis: disponiveis.reduce((s, e) => s + e.available_quantity, 0),
    };
  }, [equipments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipments.filter((eq) => {
      if (viewFilter === "inventario") {
        if (eq.is_borrowed || eq.status === "retired") return false;
      } else if (viewFilter === "reservados") {
        if (eq.reserved_quantity <= 0) return false;
      } else if (viewFilter === "em_eventos") {
        if (eq.allocated_quantity <= 0) return false;
      } else if (viewFilter === "emprestados") {
        if (eq.is_borrowed || eq.loaned_out_quantity <= 0) return false;
      } else if (viewFilter === "disponiveis") {
        if (
          eq.is_borrowed ||
          eq.status !== "available" ||
          eq.available_quantity <= 0
        ) {
          return false;
        }
      }
      if (categoryFilter !== "all" && eq.category !== categoryFilter) {
        return false;
      }
      if (typeFilter !== "all" && eq.tracking_type !== typeFilter) return false;
      if (statusFilter !== "all" && eq.status !== statusFilter) return false;
      if (!q) return true;
      return (
        eq.code.toLowerCase().includes(q) ||
        eq.name.toLowerCase().includes(q) ||
        (eq.serial_number ?? "").toLowerCase().includes(q) ||
        (eq.brand ?? "").toLowerCase().includes(q) ||
        (eq.model ?? "").toLowerCase().includes(q)
      );
    });
  }, [equipments, viewFilter, search, categoryFilter, typeFilter, statusFilter]);

  async function handleConfirmAction() {
    if (!confirmAction) return;
    setConfirmLoading(true);
    setError(null);
    try {
      const { type, eq } = confirmAction;
      if (type === "retire") {
        await apiFetch(`/api/equipments/${eq.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: "retired",
            performed_by: session?.user.fullName,
          }),
        });
        toast.success(`Baixa patrimonial registrada para ${eq.code}.`);
      } else {
        await apiFetch(`/api/equipments/${eq.id}`, { method: "DELETE" });
        toast.success(`Equipamento ${eq.code} excluído.`);
      }
      setConfirmAction(null);
      await load();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao concluir operação.";
      setError(msg);
      toast.error(msg);
      setConfirmAction(null);
    } finally {
      setConfirmLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isOperator ? "Equipamentos Reservados e Alocados" : "Equipamentos"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {isOperator
              ? "Visão do Operador: equipamentos reservados ou alocados nos eventos desta empresa."
              : "Inventário híbrido da empresa, itens emprestados, baixas e transferências entre empresas."}
          </p>
        </div>
        {permissions.canManageEquipments && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Novo Equipamento
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Quick Status View Tabs (aligned with Dashboard KPI cards) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          {
            id: "all" as const,
            label: "Todos",
            count: `${viewCounts.all} itens`,
            activeClass: "border-slate-800 bg-slate-900 text-white",
            idleClass:
              "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
            icon: null,
            show: true,
          },
          {
            id: "inventario" as const,
            label: "Inventário",
            count: `${viewCounts.inventario} un.`,
            activeClass: "border-indigo-600 bg-indigo-600 text-white",
            idleClass:
              "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50",
            icon: Boxes,
            show: !isOperator,
          },
          {
            id: "reservados" as const,
            label: "Reservados",
            count: `${viewCounts.reservados} un.`,
            activeClass: "border-amber-600 bg-amber-600 text-white",
            idleClass:
              "border-slate-200 bg-white text-amber-800 hover:border-amber-300 hover:bg-amber-50/50",
            icon: BookmarkCheck,
            show: true,
          },
          {
            id: "em_eventos" as const,
            label: "Em Eventos",
            count: `${viewCounts.em_eventos} un.`,
            activeClass: "border-sky-600 bg-sky-600 text-white",
            idleClass:
              "border-slate-200 bg-white text-sky-800 hover:border-sky-300 hover:bg-sky-50/50",
            icon: MapPin,
            show: true,
          },
          {
            id: "emprestados" as const,
            label: "Cessão / Empréstimo",
            count: `${viewCounts.emprestados} un.`,
            activeClass: "border-violet-600 bg-violet-600 text-white",
            idleClass:
              "border-slate-200 bg-white text-violet-800 hover:border-violet-300 hover:bg-violet-50/50",
            icon: Handshake,
            show: !isOperator,
          },
          {
            id: "disponiveis" as const,
            label: "Disponíveis",
            count: `${viewCounts.disponiveis} un.`,
            activeClass: "border-emerald-600 bg-emerald-600 text-white",
            idleClass:
              "border-slate-200 bg-white text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50/50",
            icon: CheckCircle2,
            show: !isOperator,
          },
        ]
          .filter((tab) => tab.show)
          .map((tab) => {
            const Icon = tab.icon;
            const active = viewFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active ? tab.activeClass : tab.idleClass
                }`}
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                <span>{tab.label}</span>
                {!loading && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}

        {viewFilter !== "all" && (
          <button
            type="button"
            onClick={() => setViewFilter("all")}
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
            Limpar filtro
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por código, nome, série ou marca..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="input-field"
        >
          <option value="all">Todas as categorias</option>
          {EQUIPMENT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value as "all" | TrackingType)
          }
          className="input-field"
        >
          <option value="all">Todos os tipos</option>
          <option value="unique">Único (Patrimônio)</option>
          <option value="bulk">Lote (Quantidade)</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | EquipmentStatus)
          }
          className="input-field"
        >
          <option value="all">Todos os status</option>
          <option value="available">Operacional</option>
          <option value="maintenance">Manutenção</option>
          <option value="retired">Baixado</option>
        </select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando inventário...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Boxes className="h-6 w-6" />}
          title={
            isOperator
              ? "Nenhum equipamento reservado ou alocado"
              : "Nenhum equipamento encontrado"
          }
          description={
            isOperator
              ? "Assim que houver reservas ou alocações em eventos, elas aparecerão aqui."
              : "Cadastre equipamentos no inventário desta empresa ou ajuste os filtros."
          }
          action={
            permissions.canManageEquipments ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" />
                Cadastrar Equipamento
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
                  <th className="px-4 py-3">Tipo / Estoque</th>
                  <th className="px-4 py-3">Posição Atual</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((eq) => (
                  <tr key={eq.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                          {eq.code}
                        </span>
                        <span className="text-xs text-slate-500">
                          {eq.category}
                        </span>
                        {eq.is_borrowed && (
                          <Badge variant="sky">
                            Emprestado de {eq.owner_company_name}
                          </Badge>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setDrawerEquipmentId(eq.id)}
                        className="mt-1 text-left font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {eq.name}
                      </button>
                      {(eq.serial_number || eq.brand) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {eq.serial_number ? `S/N: ${eq.serial_number}` : ""}
                          {eq.serial_number && eq.brand ? " • " : ""}
                          {[eq.brand, eq.model].filter(Boolean).join(" ")}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <Badge
                        variant={eq.tracking_type === "unique" ? "slate" : "sky"}
                      >
                        {eq.tracking_type === "unique" ? "Único" : "Lote"}
                      </Badge>
                      <p className="mt-1.5 text-xs text-slate-700">
                        <strong className="text-emerald-700">
                          {eq.available_quantity}
                        </strong>{" "}
                        disp. /{" "}
                        <strong>
                          {eq.is_borrowed
                            ? eq.borrowed_quantity
                            : eq.total_quantity}
                        </strong>{" "}
                        total
                      </p>
                      {(eq.reserved_quantity > 0 ||
                        eq.loaned_out_quantity > 0) && (
                        <p className="text-[11px] text-slate-500">
                          {eq.reserved_quantity > 0
                            ? `${eq.reserved_quantity} res.`
                            : ""}
                          {eq.reserved_quantity > 0 && eq.loaned_out_quantity > 0
                            ? " • "
                            : ""}
                          {eq.loaned_out_quantity > 0
                            ? `${eq.loaned_out_quantity} emprest.`
                            : ""}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        {eq.active_positions.length === 0 &&
                        eq.active_loans_out.length === 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {eq.base_location}
                          </span>
                        ) : (
                          <>
                            {eq.active_positions.map((pos) => (
                              <Link
                                key={pos.allocation_id}
                                href={`/eventos/${pos.event_id}`}
                                className="flex flex-wrap items-center gap-1.5 text-xs text-indigo-700 hover:underline"
                              >
                                <Badge
                                  variant={
                                    pos.status === "reserved"
                                      ? "amber"
                                      : "indigo"
                                  }
                                >
                                  {ALLOCATION_STATUS_LABELS[pos.status]}
                                </Badge>
                                <span>
                                  <strong>{pos.event_name}</strong> •{" "}
                                  {pos.location_name}
                                  {eq.tracking_type === "bulk"
                                    ? ` (${pos.quantity} un.)`
                                    : ""}
                                </span>
                              </Link>
                            ))}
                            {eq.active_loans_out.map((l) => (
                              <div
                                key={l.loan_id}
                                className="flex items-center gap-1.5 text-xs text-violet-700"
                              >
                                <Handshake className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {l.borrower_type === "company"
                                    ? "Cedido p/ "
                                    : "Emprestado p/ "}
                                  <strong>{l.borrower_name}</strong> (
                                  {l.quantity} un.)
                                </span>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <Badge variant={statusVariant(eq.status)}>
                        {EQUIPMENT_STATUS_LABELS[eq.status]}
                      </Badge>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDrawerEquipmentId(eq.id)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700"
                          title="Detalhes e histórico"
                        >
                          <Eye className="h-4 w-4" />
                        </button>

                        {!eq.is_borrowed &&
                          permissions.canTransferBetweenCompanies &&
                          eq.status === "available" &&
                          eq.available_quantity > 0 && (
                            <button
                              type="button"
                              onClick={() => setTransferTarget(eq)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-violet-50 hover:text-violet-700"
                              title="Transferir para outra empresa"
                            >
                              <ArrowLeftRight className="h-4 w-4" />
                            </button>
                          )}

                        {!eq.is_borrowed &&
                          permissions.canLoanBetweenCompanies &&
                          eq.status === "available" &&
                          eq.available_quantity > 0 && (
                            <button
                              type="button"
                              onClick={() => setLoanTarget(eq)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                              title="Empréstimo ou Cessão"
                            >
                              <Handshake className="h-4 w-4" />
                            </button>
                          )}

                        {!eq.is_borrowed && permissions.canManageEquipments && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(eq);
                              setModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                            title="Editar"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        )}

                        {!eq.is_borrowed &&
                          permissions.canRetireEquipment &&
                          eq.status !== "retired" && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({ type: "retire", eq })
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-800"
                              title="Baixar equipamento (Admin)"
                            >
                              <ArchiveX className="h-4 w-4" />
                            </button>
                          )}

                        {!eq.is_borrowed && permissions.canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({ type: "delete", eq })
                            }
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Excluir (Admin)"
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

      {permissions.canManageEquipments && (
        <EquipmentFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          equipment={editing}
          onSaved={() => {
            toast.success(
              editing
                ? "Equipamento atualizado com sucesso!"
                : "Equipamento cadastrado com sucesso!"
            );
            load();
          }}
        />
      )}

      <EquipmentDetailDrawer
        equipmentId={drawerEquipmentId}
        onClose={() => setDrawerEquipmentId(null)}
      />

      <TransferCompanyModal
        equipment={transferTarget}
        onClose={() => setTransferTarget(null)}
        onCompleted={() => {
          toast.success("Equipamento transferido para a empresa de destino!");
          load();
        }}
      />

      <LoanEquipmentModal
        open={Boolean(loanTarget)}
        preselectedEquipment={loanTarget}
        onClose={() => setLoanTarget(null)}
        onCompleted={() => {
          toast.success("Operação registrada com sucesso!");
          load();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        title={
          confirmAction?.type === "retire"
            ? "Confirmar Baixa Patrimonial"
            : "Excluir Equipamento"
        }
        description={
          confirmAction?.type === "retire"
            ? `Tem certeza que deseja dar baixa em "${confirmAction.eq.code} - ${confirmAction.eq.name}"? Ele ficará inativo no inventário e não poderá mais ser alocado.`
            : `Tem certeza que deseja excluir permanentemente "${confirmAction?.eq.code} - ${confirmAction?.eq.name}"? Esta ação não pode ser desfeita.`
        }
        confirmLabel={
          confirmAction?.type === "retire"
            ? "Confirmar Baixa"
            : "Excluir Permanentemente"
        }
        variant="danger"
      />
    </div>
  );
}

export default function EquipmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando inventário...
        </div>
      }
    >
      <EquipmentsPageContent />
    </Suspense>
  );
}
