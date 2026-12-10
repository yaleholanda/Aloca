"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import type { EventLocation } from "@/types/domain";

export function LocationFormModal({
  open,
  onClose,
  eventId,
  location,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  eventId: string;
  location?: EventLocation | null;
  onSaved: () => void;
}) {
  const isEditing = Boolean(location);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [responsiblePerson, setResponsiblePerson] = useState("");
  const [operatingStartTime, setOperatingStartTime] = useState("");
  const [operatingEndTime, setOperatingEndTime] = useState("");
  const [operatingHoursNotes, setOperatingHoursNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (location) {
      setName(location.name);
      setDescription(location.description ?? "");
      setResponsiblePerson(location.responsible_person ?? "");
      setOperatingStartTime(location.operating_start_time ?? "");
      setOperatingEndTime(location.operating_end_time ?? "");
      setOperatingHoursNotes(location.operating_hours_notes ?? "");
    } else {
      setName("");
      setDescription("");
      setResponsiblePerson("");
      setOperatingStartTime("");
      setOperatingEndTime("");
      setOperatingHoursNotes("");
    }
  }, [open, location]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        responsible_person: responsiblePerson.trim() || null,
        operating_start_time: operatingStartTime.trim() || null,
        operating_end_time: operatingEndTime.trim() || null,
        operating_hours_notes: operatingHoursNotes.trim() || null,
      };
      if (isEditing && location) {
        await apiFetch(`/api/events/${eventId}/locations/${location.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`/api/events/${eventId}/locations`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar local.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Editar Local / Setor" : "Novo Local / Setor do Evento"}
      description="Configure a área física dentro do evento e, se necessário, o horário específico de funcionamento."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Nome do Local / Setor *
          </label>
          <input
            type="text"
            required
            placeholder="Ex: Palco Secundário, Credenciamento, Sala Imprensa"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Responsável pelo Setor
          </label>
          <input
            type="text"
            placeholder="Ex: Carlos Mendes"
            value={responsiblePerson}
            onChange={(e) => setResponsiblePerson(e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Referência / Descrição
          </label>
          <input
            type="text"
            placeholder="Ex: Ala Leste, próximo à entrada de serviço"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input-field"
          />
        </div>

        {/* Operating Hours */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Clock className="h-3.5 w-3.5 text-indigo-600" />
            Horário Específico de Funcionamento (opcional)
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Horário de Início
              </label>
              <input
                type="time"
                value={operatingStartTime}
                onChange={(e) => setOperatingStartTime(e.target.value)}
                className="input-field font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Horário de Término
              </label>
              <input
                type="time"
                value={operatingEndTime}
                onChange={(e) => setOperatingEndTime(e.target.value)}
                className="input-field font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Dias / Observação do Horário
            </label>
            <input
              type="text"
              placeholder="Ex: Sexta e Sábado, apenas período da noite, passagem de som às 14h"
              value={operatingHoursNotes}
              onChange={(e) => setOperatingHoursNotes(e.target.value)}
              className="input-field"
            />
          </div>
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
                ? "Salvar Local"
                : "Adicionar Local"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
