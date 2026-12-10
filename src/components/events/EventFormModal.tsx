"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { toDateTimeLocalInput } from "@/lib/format";
import { apiFetch } from "@/lib/http";
import type { EventRecord, EventStatus } from "@/types/domain";

const LOCATION_PRESETS = [
  "Base / Check-in do Evento",
  "Palco Principal",
  "Backstage / Produção",
  "Credenciamento",
  "Sala VIP",
  "House Mix / Técnica",
];

interface DraftLocation {
  name: string;
  responsible_person: string;
  operating_start_time: string;
  operating_end_time: string;
}

export function EventFormModal({
  open,
  onClose,
  event,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  event?: EventRecord | null;
  onSaved: (createdEventId?: string) => void;
}) {
  const isEditing = Boolean(event);

  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [venueName, setVenueName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<EventStatus>("planned");
  const [notes, setNotes] = useState("");
  const [locations, setLocations] = useState<DraftLocation[]>([
    {
      name: "Base / Check-in do Evento",
      responsible_person: "",
      operating_start_time: "",
      operating_end_time: "",
    },
    {
      name: "Palco Principal",
      responsible_person: "",
      operating_start_time: "",
      operating_end_time: "",
    },
  ]);
  const [newLocationName, setNewLocationName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (event) {
      setName(event.name);
      setClientName(event.client_name ?? "");
      setVenueName(event.venue_name);
      setStartDate(toDateTimeLocalInput(event.start_date));
      setEndDate(toDateTimeLocalInput(event.end_date));
      setStatus(event.status);
      setNotes(event.notes ?? "");
    } else {
      const start = new Date();
      start.setMinutes(0, 0, 0);
      const end = new Date(start.getTime() + 48 * 3600_000);
      setName("");
      setClientName("");
      setVenueName("");
      setStartDate(toDateTimeLocalInput(start.toISOString()));
      setEndDate(toDateTimeLocalInput(end.toISOString()));
      setStatus("planned");
      setNotes("");
      setLocations([
        {
          name: "Base / Check-in do Evento",
          responsible_person: "",
          operating_start_time: "",
          operating_end_time: "",
        },
        {
          name: "Palco Principal",
          responsible_person: "",
          operating_start_time: "",
          operating_end_time: "",
        },
      ]);
      setNewLocationName("");
    }
  }, [open, event]);

  function addLocationDraft(locName: string) {
    const clean = locName.trim();
    if (!clean) return;
    if (locations.some((l) => l.name.toLowerCase() === clean.toLowerCase())) {
      return;
    }
    setLocations((prev) => [
      ...prev,
      {
        name: clean,
        responsible_person: "",
        operating_start_time: "",
        operating_end_time: "",
      },
    ]);
    setNewLocationName("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      if (isEditing && event) {
        await apiFetch(`/api/events/${event.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            name: name.trim(),
            client_name: clientName.trim() || null,
            venue_name: venueName.trim(),
            start_date: new Date(startDate).toISOString(),
            end_date: new Date(endDate).toISOString(),
            status,
            notes: notes.trim() || null,
          }),
        });
        onSaved(event.id);
      } else {
        const res = await apiFetch<{ event: { id: string } }>("/api/events", {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            client_name: clientName.trim() || null,
            venue_name: venueName.trim(),
            start_date: new Date(startDate).toISOString(),
            end_date: new Date(endDate).toISOString(),
            status,
            notes: notes.trim() || null,
            initial_locations: locations
              .filter((l) => l.name.trim())
              .map((l) => ({
                name: l.name.trim(),
                responsible_person: l.responsible_person.trim() || null,
                operating_start_time: l.operating_start_time.trim() || null,
                operating_end_time: l.operating_end_time.trim() || null,
              })),
          }),
        });
        onSaved(res.event.id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar evento.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Editar Evento" : "Novo Evento"}
      description="Defina o período, espaço e os locais/setores onde os equipamentos irão circular."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Nome do Evento *
          </label>
          <input
            type="text"
            required
            placeholder="Ex: Congresso Nacional de Engenharia 2026"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input-field"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cliente / Produtora
            </label>
            <input
              type="text"
              placeholder="Ex: Horizonte Eventos"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Espaço / Endereço *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Centro de Convenções Expo"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              className="input-field"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Início *
            </label>
            <input
              type="datetime-local"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Término *
            </label>
            <input
              type="datetime-local"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as EventStatus)}
              className="input-field"
            >
              <option value="planned">Planejado</option>
              <option value="active">Em Andamento</option>
              <option value="completed">Concluído</option>
              <option value="cancelled">Cancelado</option>
            </select>
          </div>
        </div>
        <p className="-mt-2 text-[11px] text-slate-500">
          Status automático pela janela: eventos <strong>Planejados</strong> passam
          para <strong>Em Andamento</strong> ao iniciar e para{" "}
          <strong>Concluído (aguardando recolha)</strong> após o término.
        </p>

        {!isEditing && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="block text-xs font-semibold text-slate-800">
              Locais / Setores Iniciais do Evento
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Os equipamentos poderão circular entre estes setores durante o evento
              (você também pode adicionar mais depois).
            </p>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {LOCATION_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => addLocationDraft(preset)}
                  className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  + {preset}
                </button>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                placeholder="Adicionar setor personalizado (ex: Sala Imprensa)"
                value={newLocationName}
                onChange={(e) => setNewLocationName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addLocationDraft(newLocationName);
                  }
                }}
                className="input-field"
              />
              <button
                type="button"
                onClick={() => addLocationDraft(newLocationName)}
                className="btn-secondary shrink-0"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>

            {locations.length > 0 && (
              <div className="mt-3 space-y-2">
                {locations.map((loc, idx) => (
                  <div
                    key={loc.name}
                    className="space-y-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-xs font-semibold text-slate-800">
                        {loc.name}
                      </span>
                      <input
                        type="text"
                        placeholder="Responsável (opcional)"
                        value={loc.responsible_person}
                        onChange={(e) =>
                          setLocations((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, responsible_person: e.target.value }
                                : item
                            )
                          )
                        }
                        className="w-40 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLocations((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Remover local"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>Funcionamento (opcional):</span>
                      <input
                        type="time"
                        aria-label={`Horário de início de ${loc.name}`}
                        value={loc.operating_start_time}
                        onChange={(e) =>
                          setLocations((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, operating_start_time: e.target.value }
                                : item
                            )
                          )
                        }
                        className="rounded border border-slate-200 px-2 py-0.5 font-mono text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                      <span>às</span>
                      <input
                        type="time"
                        aria-label={`Horário de término de ${loc.name}`}
                        value={loc.operating_end_time}
                        onChange={(e) =>
                          setLocations((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, operating_end_time: e.target.value }
                                : item
                            )
                          )
                        }
                        className="rounded border border-slate-200 px-2 py-0.5 font-mono text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Observações
          </label>
          <textarea
            rows={2}
            placeholder="Instruções de acesso, docas, horários de carga e descarga..."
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
                : "Criar Evento"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
