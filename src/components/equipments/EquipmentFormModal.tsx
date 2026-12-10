"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import {
  EQUIPMENT_CATEGORIES,
  type EquipmentStatus,
  type EquipmentWithAvailability,
  type StockLocation,
  type TrackingType,
} from "@/types/domain";

export function EquipmentFormModal({
  open,
  onClose,
  equipment,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  equipment?: EquipmentWithAvailability | null;
  onSaved: () => void;
}) {
  const { permissions } = useSession();
  const isEditing = Boolean(equipment);

  const [stockLocations, setStockLocations] = useState<StockLocation[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(EQUIPMENT_CATEGORIES[0]);
  const [trackingType, setTrackingType] = useState<TrackingType>("unique");
  const [serialNumber, setSerialNumber] = useState("");
  const [totalQuantity, setTotalQuantity] = useState(1);
  const [status, setStatus] = useState<EquipmentStatus>("available");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [stockLocationId, setStockLocationId] = useState("");
  const [baseLocation, setBaseLocation] = useState("Depósito Central");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);

    apiFetch<{ stock_locations: StockLocation[] }>("/api/stock-locations")
      .then((res) => {
        setStockLocations(res.stock_locations);
        if (!equipment && res.stock_locations[0]) {
          setStockLocationId(res.stock_locations[0].id);
          setBaseLocation(res.stock_locations[0].name);
        }
      })
      .catch(() => setStockLocations([]));

    if (equipment) {
      setCode(equipment.code);
      setName(equipment.name);
      setCategory(equipment.category);
      setTrackingType(equipment.tracking_type);
      setSerialNumber(equipment.serial_number ?? "");
      setTotalQuantity(equipment.total_quantity);
      setStatus(equipment.status);
      setBrand(equipment.brand ?? "");
      setModel(equipment.model ?? "");
      setStockLocationId(equipment.stock_location_id ?? "");
      setBaseLocation(equipment.base_location);
      setNotes(equipment.notes ?? "");
    } else {
      setCode("");
      setName("");
      setCategory(EQUIPMENT_CATEGORIES[0]);
      setTrackingType("unique");
      setSerialNumber("");
      setTotalQuantity(1);
      setStatus("available");
      setBrand("");
      setModel("");
      setStockLocationId("");
      setBaseLocation("Depósito Central");
      setNotes("");
    }
  }, [open, equipment]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const selectedStock = stockLocations.find((s) => s.id === stockLocationId);
      const payload = {
        code: code.trim(),
        name: name.trim(),
        category,
        tracking_type: trackingType,
        serial_number:
          trackingType === "unique" ? serialNumber.trim() || null : null,
        total_quantity: trackingType === "unique" ? 1 : Number(totalQuantity),
        status,
        brand: brand.trim() || null,
        model: model.trim() || null,
        stock_location_id: stockLocationId || null,
        base_location:
          selectedStock?.name || baseLocation.trim() || "Depósito Central",
        notes: notes.trim() || null,
      };

      if (isEditing && equipment) {
        await apiFetch(`/api/equipments/${equipment.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/equipments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao salvar equipamento."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Editar Equipamento" : "Novo Equipamento"}
      description="Cadastre itens patrimoniados (únicos) ou controlados por quantidade em lote."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            Tipo de Controle
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setTrackingType("unique");
                setTotalQuantity(1);
              }}
              className={`rounded-xl border p-3 text-left transition ${
                trackingType === "unique"
                  ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">
                Item Único (Patrimônio)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                1 unidade com nº de série/patrimônio exclusivo.
              </p>
            </button>
            <button
              type="button"
              onClick={() => {
                setTrackingType("bulk");
                if (totalQuantity < 2) setTotalQuantity(10);
              }}
              className={`rounded-xl border p-3 text-left transition ${
                trackingType === "bulk"
                  ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <p className="text-sm font-semibold text-slate-900">
                Lote (Quantidade)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Múltiplas unidades (cabos, rádios, adaptadores).
              </p>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Código / Patrimônio *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: AUD-003"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="input-field font-mono uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome do Equipamento *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Mesa de Som Digital Yamaha TF5"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Categoria *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field"
            >
              {EQUIPMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {trackingType === "unique" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Número de Série
              </label>
              <input
                type="text"
                placeholder="Ex: SN-2026-00912"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                className="input-field font-mono"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Quantidade Total em Estoque *
              </label>
              <input
                type="number"
                min={1}
                required
                value={totalQuantity}
                onChange={(e) => setTotalQuantity(Number(e.target.value))}
                className="input-field"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Marca
            </label>
            <input
              type="text"
              placeholder="Ex: Yamaha"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Modelo
            </label>
            <input
              type="text"
              placeholder="Ex: TF5"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Status Operacional
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as EquipmentStatus)}
              className="input-field"
            >
              <option value="available">Operacional</option>
              <option value="maintenance">Em Manutenção</option>
              {(permissions.canRetireEquipment ||
                equipment?.status === "retired") && (
                <option value="retired">Baixado (Apenas Admin)</option>
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Local de Estoque (Base)
          </label>
          {stockLocations.length > 0 ? (
            <select
              value={stockLocationId}
              onChange={(e) => {
                setStockLocationId(e.target.value);
                const found = stockLocations.find(
                  (s) => s.id === e.target.value
                );
                if (found) setBaseLocation(found.name);
              }}
              className="input-field"
            >
              <option value="">Selecionar local de estoque...</option>
              {stockLocations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.address ? ` — ${s.address}` : ""}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              placeholder="Ex: Depósito Central"
              value={baseLocation}
              onChange={(e) => setBaseLocation(e.target.value)}
              className="input-field"
            />
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Observações Técnicas
          </label>
          <textarea
            rows={2}
            placeholder="Acessórios inclusos, voltagem, cuidados no transporte..."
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
            {submitting
              ? "Salvando..."
              : isEditing
                ? "Salvar Alterações"
                : "Cadastrar Equipamento"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
