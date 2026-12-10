"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Modal } from "@/components/ui/Modal";
import { toDateTimeLocalInput } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type {
  EnrichedAllocation,
  EquipmentWithAvailability,
  EventDetail,
  EventLocation,
  EventSummary,
  ReturnCondition,
} from "@/types/domain";

// ---------------------------------------------------------------------------
// 1. Reservar ou Alocar Equipamento no Evento (Admin / Supervisor)
// ---------------------------------------------------------------------------
export function AllocateEquipmentModal({
  open,
  onClose,
  eventId,
  locations,
  defaultLocationId,
  defaultMode = "allocate",
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  locations: EventLocation[];
  defaultLocationId?: string;
  defaultMode?: "reserve" | "allocate";
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [equipments, setEquipments] = useState<EquipmentWithAvailability[]>([]);
  const [equipmentId, setEquipmentId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [mode, setMode] = useState<"reserve" | "allocate">(defaultMode);
  const [quantity, setQuantity] = useState(1);
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotes("");
    setQuantity(1);
    setMode(defaultMode);
    setPerformedBy(session?.user.fullName || "Operador");
    setLocationId(defaultLocationId || locations[0]?.id || "");
    setLoading(true);
    apiFetch<{ equipments: EquipmentWithAvailability[] }>("/api/equipments")
      .then((res) => {
        const available = res.equipments.filter(
          (eq) => eq.status === "available" && eq.available_quantity > 0
        );
        setEquipments(available);
        setEquipmentId(available[0]?.id ?? "");
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Erro ao listar equipamentos."
        )
      )
      .finally(() => setLoading(false));
  }, [open, defaultLocationId, defaultMode, locations, session?.user.fullName]);

  const selectedEquipment = equipments.find((e) => e.id === equipmentId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!equipmentId || !locationId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/allocations", {
        method: "POST",
        body: JSON.stringify({
          equipment_id: equipmentId,
          event_id: eventId,
          location_id: locationId,
          mode,
          quantity:
            selectedEquipment?.tracking_type === "bulk" ? Number(quantity) : 1,
          performed_by: performedBy.trim() || session?.user.fullName || "Operador",
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao reservar/alocar equipamento."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        mode === "reserve"
          ? "Reservar Equipamento para o Evento"
          : "Alocar Equipamento em Campo"
      }
      description="Reserve previamente para o evento ou aloque diretamente em um setor operacional."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode("reserve")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "reserve"
                ? "bg-white text-amber-800 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Reservar (Pré-alocação)
          </button>
          <button
            type="button"
            onClick={() => setMode("allocate")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "allocate"
                ? "bg-white text-indigo-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Alocar Agora (Em Campo)
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Buscando estoque disponível...</p>
        ) : equipments.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            Nenhum equipamento disponível no estoque da empresa no momento.
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Equipamento Disponível *
              </label>
              <select
                value={equipmentId}
                onChange={(e) => {
                  setEquipmentId(e.target.value);
                  setQuantity(1);
                }}
                className="input-field"
                required
              >
                {equipments.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    [{eq.code}] {eq.name}
                    {eq.is_borrowed ? ` (Emprestado de ${eq.owner_company_name})` : ""}
                    {" — "}
                    {eq.tracking_type === "bulk"
                      ? `${eq.available_quantity} disp.`
                      : "Único (Disponível)"}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Local / Setor no Evento *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="input-field"
                  required
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.operating_start_time && loc.operating_end_time
                        ? ` (${loc.operating_start_time}–${loc.operating_end_time})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {selectedEquipment?.tracking_type === "bulk" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade (máx. {selectedEquipment.available_quantity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedEquipment.available_quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="input-field"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade
                  </label>
                  <input
                    type="text"
                    disabled
                    value="1 unidade (Patrimônio único)"
                    className="input-field"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Responsável *
              </label>
              <input
                type="text"
                required
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observação
              </label>
              <input
                type="text"
                placeholder="Ex: Separar case completo e cabos de força"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={
              submitting || equipments.length === 0 || locations.length === 0
            }
          >
            {submitting
              ? "Processando..."
              : mode === "reserve"
                ? "Confirmar Reserva"
                : "Confirmar Alocação"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 2. Movimentar Equipamento entre Locais do MESMO Evento
// ---------------------------------------------------------------------------
export function MoveLocationModal({
  allocation,
  locations,
  onClose,
  onCompleted,
}: {
  allocation: EnrichedAllocation | null;
  locations: EventLocation[];
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const otherLocations = locations.filter(
    (l) => l.id !== allocation?.current_location_id
  );
  const [toLocationId, setToLocationId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allocation) return;
    setError(null);
    setNotes("");
    setPerformedBy(session?.user.fullName || "Operador");
    setQuantity(allocation.quantity);
    const dest = locations.find((l) => l.id !== allocation.current_location_id);
    setToLocationId(dest?.id ?? "");
  }, [allocation, locations, session?.user.fullName]);

  if (!allocation) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allocation || !toLocationId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/allocations/${allocation.id}/move`, {
        method: "POST",
        body: JSON.stringify({
          to_location_id: toLocationId,
          quantity:
            allocation.equipment.tracking_type === "bulk"
              ? Number(quantity)
              : 1,
          performed_by: performedBy.trim() || session?.user.fullName || "Operador",
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao movimentar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(allocation)}
      onClose={onClose}
      title="Movimentar para Outro Local do Evento"
      description="Registre o deslocamento interno do equipamento mantendo o histórico completo."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="font-mono font-semibold text-indigo-600">
            {allocation.equipment.code}
          </p>
          <p className="font-semibold text-slate-900">
            {allocation.equipment.name}
          </p>
          <div className="mt-2 flex items-center gap-2 text-slate-600">
            <span>
              Origem: <strong>{allocation.location.name}</strong>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Destino:{" "}
              <strong className="text-indigo-700">
                {otherLocations.find((l) => l.id === toLocationId)?.name ?? "—"}
              </strong>
            </span>
          </div>
        </div>

        {otherLocations.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Cadastre pelo menos mais um local/setor neste evento para movimentar
            este equipamento.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Local de Destino *
                </label>
                <select
                  value={toLocationId}
                  onChange={(e) => setToLocationId(e.target.value)}
                  className="input-field"
                  required
                >
                  {otherLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.operating_start_time && loc.operating_end_time
                        ? ` (${loc.operating_start_time}–${loc.operating_end_time})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              {allocation.equipment.tracking_type === "bulk" &&
              allocation.quantity > 1 ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Qtd. a mover (de {allocation.quantity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={allocation.quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="input-field"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade
                  </label>
                  <input
                    type="text"
                    disabled
                    value={`${allocation.quantity} unidade(s)`}
                    className="input-field"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Quem realizou a movimentação? *
              </label>
              <input
                type="text"
                required
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Motivo / Observação
              </label>
              <input
                type="text"
                placeholder="Ex: Passagem de som no Palco Principal"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || otherLocations.length === 0}
          >
            {submitting ? "Movimentando..." : "Confirmar Movimentação"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 3. Transferir Equipamento para OUTRO Evento da mesma empresa
// ---------------------------------------------------------------------------
export function TransferEventModal({
  allocation,
  onClose,
  onCompleted,
}: {
  allocation: EnrichedAllocation | null;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [destLocations, setDestLocations] = useState<EventLocation[]>([]);
  const [toEventId, setToEventId] = useState("");
  const [toLocationId, setToLocationId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allocation) return;
    setError(null);
    setNotes("");
    setPerformedBy(session?.user.fullName || "Operador");
    setQuantity(allocation.quantity);
    setLoadingEvents(true);

    apiFetch<{ events: EventSummary[] }>("/api/events")
      .then((res) => {
        const candidates = res.events.filter(
          (ev) =>
            ev.id !== allocation.event_id &&
            (ev.status === "planned" || ev.status === "active")
        );
        setEvents(candidates);
        setToEventId(candidates[0]?.id ?? "");
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Erro ao carregar eventos."
        )
      )
      .finally(() => setLoadingEvents(false));
  }, [allocation, session?.user.fullName]);

  useEffect(() => {
    if (!toEventId) {
      setDestLocations([]);
      setToLocationId("");
      return;
    }
    apiFetch<{ event: EventDetail }>(`/api/events/${toEventId}`)
      .then((res) => {
        setDestLocations(res.event.locations);
        setToLocationId(res.event.locations[0]?.id ?? "");
      })
      .catch(() => {
        setDestLocations([]);
        setToLocationId("");
      });
  }, [toEventId]);

  if (!allocation) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allocation || !toEventId || !toLocationId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/allocations/${allocation.id}/transfer`, {
        method: "POST",
        body: JSON.stringify({
          to_event_id: toEventId,
          to_location_id: toLocationId,
          quantity:
            allocation.equipment.tracking_type === "bulk"
              ? Number(quantity)
              : 1,
          performed_by: performedBy.trim() || session?.user.fullName || "Operador",
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao transferir.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(allocation)}
      onClose={onClose}
      title="Transferir para Outro Evento"
      description="Realoca diretamente de um evento para outro mantendo a rastreabilidade."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="font-mono font-semibold text-indigo-600">
            {allocation.equipment.code}
          </p>
          <p className="font-semibold text-slate-900">
            {allocation.equipment.name} ({allocation.quantity} un.)
          </p>
          <p className="mt-1 text-slate-500">
            Origem: {allocation.event.name} • {allocation.location.name}
          </p>
        </div>

        {loadingEvents ? (
          <p className="text-sm text-slate-500">Buscando eventos ativos...</p>
        ) : events.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Não há outro evento ativo ou planejado disponível para receber esta
            transferência.
          </p>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Evento de Destino *
              </label>
              <select
                value={toEventId}
                onChange={(e) => setToEventId(e.target.value)}
                className="input-field"
                required
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.venue_name})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Local no Evento de Destino *
                </label>
                <select
                  value={toLocationId}
                  onChange={(e) => setToLocationId(e.target.value)}
                  className="input-field"
                  required
                >
                  {destLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              {allocation.equipment.tracking_type === "bulk" &&
              allocation.quantity > 1 ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Qtd. a transferir (de {allocation.quantity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={allocation.quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="input-field"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade
                  </label>
                  <input
                    type="text"
                    disabled
                    value={`${allocation.quantity} unidade(s)`}
                    className="input-field"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Responsável pela Transferência *
              </label>
              <input
                type="text"
                required
                value={performedBy}
                onChange={(e) => setPerformedBy(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observação / Transporte
              </label>
              <input
                type="text"
                placeholder="Ex: Enviado na van de logística 2"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || events.length === 0 || !toLocationId}
          >
            {submitting ? "Transferindo..." : "Confirmar Transferência"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 4. Conferência e Recolhimento Pós-Evento (Admin, Supervisor e Operador)
// ---------------------------------------------------------------------------
export function ReturnAllocationModal({
  allocation,
  onClose,
  onCompleted,
}: {
  allocation: EnrichedAllocation | null;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [quantity, setQuantity] = useState(1);
  const [condition, setCondition] = useState<ReturnCondition>("ok");
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allocation) return;
    setError(null);
    setNotes("");
    setCondition("ok");
    setPerformedBy(session?.user.fullName || "Operador");
    setQuantity(allocation.quantity);
  }, [allocation, session?.user.fullName]);

  if (!allocation) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allocation) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/allocations/${allocation.id}/return`, {
        method: "POST",
        body: JSON.stringify({
          quantity:
            allocation.equipment.tracking_type === "bulk"
              ? Number(quantity)
              : 1,
          return_condition: condition,
          performed_by: performedBy.trim() || session?.user.fullName || "Operador",
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao registrar conferência."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(allocation)}
      onClose={onClose}
      title="Conferir e Recolher Pós-Evento"
      description="Registre o estado do equipamento recolhido e libere-o de volta para o estoque base."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="font-mono font-semibold text-indigo-600">
            {allocation.equipment.code}
          </p>
          <p className="font-semibold text-slate-900">
            {allocation.equipment.name}
          </p>
          <p className="mt-1 text-slate-500">
            Recolhendo de: <strong>{allocation.location.name}</strong> → Retorno
            para: <strong>{allocation.equipment.base_location}</strong>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Estado na Conferência *
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as ReturnCondition)}
              className="input-field"
            >
              <option value="ok">OK — Sem avarias</option>
              <option value="damaged">Avariado / Precisa manutenção</option>
              <option value="missing_parts">Faltando cabos / acessórios</option>
            </select>
          </div>

          {allocation.equipment.tracking_type === "bulk" &&
          allocation.quantity > 1 ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Quantidade recolhida (de {allocation.quantity}) *
              </label>
              <input
                type="number"
                min={1}
                max={allocation.quantity}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="input-field"
                required
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Quantidade
              </label>
              <input
                type="text"
                disabled
                value={`${allocation.quantity} unidade(s)`}
                className="input-field"
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Conferido por *
          </label>
          <input
            type="text"
            required
            value={performedBy}
            onChange={(e) => setPerformedBy(e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Observações da Conferência
          </label>
          <input
            type="text"
            placeholder="Ex: Conferido com case, fonte e 2 microfones completos"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="input-field"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={submitting}
          >
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? "Registrando..." : "Confirmar Conferência e Recolhimento"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// 5. Agendar Movimentação para Outro Local do Evento (Admin / Supervisor)
// ---------------------------------------------------------------------------
export function ScheduleMoveModal({
  allocation,
  locations,
  onClose,
  onCompleted,
}: {
  allocation: EnrichedAllocation | null;
  locations: EventLocation[];
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const otherLocations = locations.filter(
    (l) => l.id !== allocation?.current_location_id
  );
  const [toLocationId, setToLocationId] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [performedBy, setPerformedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allocation) return;
    setError(null);
    setNotes("");
    setPerformedBy(session?.user.fullName || "Operador");
    setQuantity(allocation.quantity);
    const dest = locations.find((l) => l.id !== allocation.current_location_id);
    setToLocationId(dest?.id ?? "");
    const nextHour = new Date(Date.now() + 3600_000);
    nextHour.setSeconds(0, 0);
    setScheduledFor(toDateTimeLocalInput(nextHour.toISOString()));
  }, [allocation, locations, session?.user.fullName]);

  if (!allocation) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!allocation || !toLocationId || !scheduledFor) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/allocations/${allocation.id}/schedule-move`, {
        method: "POST",
        body: JSON.stringify({
          to_location_id: toLocationId,
          scheduled_for: new Date(scheduledFor).toISOString(),
          quantity:
            allocation.equipment.tracking_type === "bulk"
              ? Number(quantity)
              : 1,
          performed_by:
            performedBy.trim() || session?.user.fullName || "Operador",
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao agendar movimentação."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(allocation)}
      onClose={onClose}
      title="Agendar Movimentação para Outro Local"
      description="Programe a data e o horário em que este equipamento deverá mudar de setor dentro do evento."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="font-mono font-semibold text-indigo-600">
            {allocation.equipment.code}
          </p>
          <p className="font-semibold text-slate-900">
            {allocation.equipment.name}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-slate-600">
            <span>
              Origem: <strong>{allocation.location.name}</strong>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Destino:{" "}
              <strong className="text-sky-700">
                {otherLocations.find((l) => l.id === toLocationId)?.name ?? "—"}
              </strong>
            </span>
          </div>
        </div>

        {otherLocations.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Cadastre pelo menos mais um local/setor neste evento para agendar
            uma movimentação.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Local de Destino *
                </label>
                <select
                  value={toLocationId}
                  onChange={(e) => setToLocationId(e.target.value)}
                  className="input-field"
                  required
                >
                  {otherLocations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.operating_start_time && loc.operating_end_time
                        ? ` (${loc.operating_start_time}–${loc.operating_end_time})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Data e Horário Agendado *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocation.equipment.tracking_type === "bulk" &&
              allocation.quantity > 1 ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Qtd. a mover (de {allocation.quantity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={allocation.quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="input-field"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade
                  </label>
                  <input
                    type="text"
                    disabled
                    value={`${allocation.quantity} unidade(s)`}
                    className="input-field"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Agendado por *
                </label>
                <input
                  type="text"
                  required
                  value={performedBy}
                  onChange={(e) => setPerformedBy(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Motivo / Instruções para a Equipe
              </label>
              <input
                type="text"
                placeholder="Ex: Mover logo após o encerramento da palestra da manhã"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field"
              />
            </div>
          </>
        )}

        <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary"
            disabled={submitting}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || otherLocations.length === 0}
          >
            {submitting ? "Agendando..." : "Confirmar Agendamento"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
