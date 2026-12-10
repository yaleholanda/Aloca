"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ArrowRight, Download, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  MOVEMENT_ACTION_LABELS,
  escapeCsvCell,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EnrichedMovementLog, MovementAction } from "@/types/domain";

function actionVariant(action: MovementAction) {
  switch (action) {
    case "reserve":
      return "amber" as const;
    case "allocate":
      return "indigo" as const;
    case "move_location":
      return "sky" as const;
    case "transfer_event":
    case "transfer_company":
      return "violet" as const;
    case "return":
    case "loan_return":
      return "emerald" as const;
    case "loan_out":
      return "amber" as const;
    case "retire":
      return "rose" as const;
    case "status_change":
      return "slate" as const;
  }
}

export default function MovementsPage() {
  const [movements, setMovements] = useState<EnrichedMovementLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<"all" | MovementAction>(
    "all"
  );

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await apiFetch<{ movements: EnrichedMovementLog[] }>(
        "/api/movements"
      );
      setMovements(res.movements);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao carregar movimentações."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movements.filter((m) => {
      if (actionFilter !== "all" && m.action !== actionFilter) return false;
      if (!q) return true;
      return (
        m.equipment_code.toLowerCase().includes(q) ||
        m.equipment_name.toLowerCase().includes(q) ||
        m.performed_by.toLowerCase().includes(q) ||
        (m.from_company_name ?? "").toLowerCase().includes(q) ||
        (m.to_company_name ?? "").toLowerCase().includes(q) ||
        (m.from_event_name ?? "").toLowerCase().includes(q) ||
        (m.from_location_name ?? "").toLowerCase().includes(q) ||
        (m.to_event_name ?? "").toLowerCase().includes(q) ||
        (m.to_location_name ?? "").toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [movements, search, actionFilter]);

  function handleExportCsv() {
    const headers = [
      "Data/Hora",
      "Ação",
      "Código",
      "Equipamento",
      "Quantidade",
      "Origem",
      "Destino",
      "Responsável",
      "Observações",
    ];
    const rows = filtered.map((m) => {
      const origin = m.from_company_name
        ? m.from_company_name
        : m.from_event_name
          ? `${m.from_event_name} (${m.from_location_name ?? "—"})`
          : "Estoque Base";
      const dest = m.to_company_name
        ? m.to_company_name
        : m.to_event_name
          ? `${m.to_event_name} (${m.to_location_name ?? "—"})`
          : "Estoque Base";
      return [
        formatDateTime(m.created_at),
        MOVEMENT_ACTION_LABELS[m.action],
        m.equipment_code,
        m.equipment_name,
        m.quantity,
        origin,
        dest,
        m.performed_by,
        m.notes ?? "",
      ]
        .map(escapeCsvCell)
        .join(";");
    });

    const csv = "\uFEFF" + [headers.join(";"), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aloca-movimentacoes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Histórico de Movimentações
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Auditoria completa de reservas, alocações, trocas de local,
            empréstimos, transferências entre empresas, baixas e conferências.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filtered.length === 0}
          className="btn-secondary"
        >
          <Download className="h-4 w-4" />
          Exportar CSV ({filtered.length})
        </button>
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
            placeholder="Buscar por código, equipamento, evento, empresa ou responsável..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) =>
            setActionFilter(e.target.value as "all" | MovementAction)
          }
          className="input-field"
        >
          <option value="all">Todas as ações</option>
          {(Object.keys(MOVEMENT_ACTION_LABELS) as MovementAction[]).map(
            (key) => (
              <option key={key} value={key}>
                {MOVEMENT_ACTION_LABELS[key]}
              </option>
            )
          )}
        </select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Carregando movimentações...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-6 w-6" />}
          title="Nenhuma movimentação encontrada"
          description="As operações realizadas nesta empresa aparecerão registradas aqui."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data / Hora</th>
                  <th className="px-4 py-3">Ação</th>
                  <th className="px-4 py-3">Equipamento</th>
                  <th className="px-4 py-3">Trajeto</th>
                  <th className="px-4 py-3">Responsável</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-500">
                      {formatDateTime(m.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge variant={actionVariant(m.action)}>
                        {MOVEMENT_ACTION_LABELS[m.action]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-indigo-700">
                          {m.equipment_code}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {m.quantity} un.
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-900">
                        {m.equipment_name}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>
                          {m.from_company_name
                            ? m.from_company_name
                            : m.from_event_name
                              ? `${m.from_event_name} (${m.from_location_name ?? "—"})`
                              : "Estoque Base"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-semibold text-slate-900">
                          {m.to_company_name
                            ? m.to_company_name
                            : m.to_event_name
                              ? `${m.to_event_name} (${m.to_location_name ?? "—"})`
                              : "Estoque Base"}
                        </span>
                      </div>
                      {m.notes && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          {m.notes}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-slate-700">
                      {m.performed_by}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
