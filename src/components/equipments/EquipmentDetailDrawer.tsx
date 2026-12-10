"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarRange,
  Clock,
  ExternalLink,
  MapPin,
  Package,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  EQUIPMENT_STATUS_LABELS,
  MOVEMENT_ACTION_LABELS,
  TRACKING_TYPE_LABELS,
  formatDateTime,
} from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type {
  EnrichedMovementLog,
  EquipmentWithAvailability,
} from "@/types/domain";

export function EquipmentDetailDrawer({
  equipmentId,
  onClose,
}: {
  equipmentId: string | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [equipment, setEquipment] = useState<EquipmentWithAvailability | null>(
    null
  );
  const [movements, setMovements] = useState<EnrichedMovementLog[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!equipmentId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    apiFetch<{
      equipment: EquipmentWithAvailability;
      movements: EnrichedMovementLog[];
    }>(`/api/equipments/${equipmentId}`)
      .then((res) => {
        if (cancelled) return;
        setEquipment(res.equipment);
        setMovements(res.movements);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Erro ao carregar detalhes.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [equipmentId]);

  if (!equipmentId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold text-indigo-600">
              {equipment?.code ?? "Carregando..."}
            </p>
            <h2 className="truncate text-base font-semibold text-slate-900">
              {equipment?.name ?? "Detalhes do Equipamento"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <p className="text-sm text-slate-500">Carregando rastreamento...</p>
          ) : error ? (
            <p className="text-sm text-rose-600">{error}</p>
          ) : equipment ? (
            <div className="space-y-6">
              {/* Metadata summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="indigo">{equipment.category}</Badge>
                  <Badge variant="slate">
                    {TRACKING_TYPE_LABELS[equipment.tracking_type]}
                  </Badge>
                  <Badge
                    variant={
                      equipment.status === "available"
                        ? "emerald"
                        : equipment.status === "maintenance"
                          ? "amber"
                          : "rose"
                    }
                  >
                    {EQUIPMENT_STATUS_LABELS[equipment.status]}
                  </Badge>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Estoque Total</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {equipment.total_quantity} un.
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Disponível / Alocado</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      <span className="text-emerald-700">
                        {equipment.available_quantity} disp.
                      </span>{" "}
                      /{" "}
                      <span className="text-indigo-700">
                        {equipment.allocated_quantity} aloc.
                      </span>
                    </dd>
                  </div>
                  {equipment.serial_number && (
                    <div>
                      <dt className="text-slate-500">Nº de Série</dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-800">
                        {equipment.serial_number}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-slate-500">Depósito Base</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {equipment.base_location}
                    </dd>
                  </div>
                  {(equipment.brand || equipment.model) && (
                    <div className="col-span-2">
                      <dt className="text-slate-500">Marca / Modelo</dt>
                      <dd className="mt-0.5 font-medium text-slate-800">
                        {[equipment.brand, equipment.model]
                          .filter(Boolean)
                          .join(" • ")}
                      </dd>
                    </div>
                  )}
                </dl>
                {equipment.notes && (
                  <p className="mt-3 border-t border-slate-200 pt-2.5 text-xs text-slate-600">
                    {equipment.notes}
                  </p>
                )}
              </div>

              {/* Active Positions */}
              <div>
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                  Onde está agora ({equipment.active_positions.length})
                </h3>
                {equipment.active_positions.length === 0 ? (
                  <div className="mt-2.5 flex items-center gap-2.5 rounded-xl border border-slate-200 p-3.5 text-xs text-slate-600">
                    <Package className="h-4 w-4 text-emerald-600" />
                    Todas as unidades estão na base ({equipment.base_location}).
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-2">
                    {equipment.active_positions.map((pos) => (
                      <Link
                        key={pos.allocation_id}
                        href={`/eventos/${pos.event_id}`}
                        onClick={onClose}
                        className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <CalendarRange className="h-3.5 w-3.5 text-indigo-600" />
                            <span className="truncate">{pos.event_name}</span>
                          </div>
                          <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                            <MapPin className="h-3 w-3 text-slate-400" />
                            Local atual:{" "}
                            <strong className="text-slate-800">
                              {pos.location_name}
                            </strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="indigo">{pos.quantity} un.</Badge>
                          <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Timeline */}
              <div>
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Histórico de Movimentações ({movements.length})
                </h3>
                {movements.length === 0 ? (
                  <p className="mt-2.5 text-xs text-slate-500">
                    Nenhuma movimentação registrada ainda.
                  </p>
                ) : (
                  <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
                    {movements.map((m) => (
                      <li key={m.id} className="relative">
                        <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500" />
                        <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {MOVEMENT_ACTION_LABELS[m.action]} ({m.quantity} un.)
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {formatDateTime(m.created_at)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-slate-600">
                            <span>
                              {m.from_event_name
                                ? `${m.from_event_name} • ${m.from_location_name ?? "—"}`
                                : "Depósito Base"}
                            </span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="font-medium text-slate-900">
                              {m.to_event_name
                                ? `${m.to_event_name} • ${m.to_location_name ?? "—"}`
                                : "Depósito Base"}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Por: <strong>{m.performed_by}</strong>
                            {m.notes ? ` — ${m.notes}` : ""}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
