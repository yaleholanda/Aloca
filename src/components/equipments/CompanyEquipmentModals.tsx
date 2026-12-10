"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import type { Company, EquipmentWithAvailability } from "@/types/domain";

export function TransferCompanyModal({
  equipment,
  onClose,
  onCompleted,
}: {
  equipment: EquipmentWithAvailability | null;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [toCompanyId, setToCompanyId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!equipment) return;
    setError(null);
    setNotes("");
    setQuantity(equipment.available_quantity || 1);
    setLoading(true);
    apiFetch<{ companies: Company[] }>("/api/companies")
      .then((res) => {
        const others = res.companies.filter(
          (c) => c.id !== session?.activeCompany?.id
        );
        setCompanies(others);
        setToCompanyId(others[0]?.id ?? "");
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Erro ao carregar empresas."
        )
      )
      .finally(() => setLoading(false));
  }, [equipment, session?.activeCompany?.id]);

  if (!equipment) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!equipment || !toCompanyId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/api/equipments/${equipment.id}/transfer-company`, {
        method: "POST",
        body: JSON.stringify({
          to_company_id: toCompanyId,
          quantity: equipment.tracking_type === "bulk" ? Number(quantity) : 1,
          performed_by: session?.user.fullName,
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro na transferência.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(equipment)}
      onClose={onClose}
      title="Transferir Equipamento entre Empresas"
      description="Transfere definitivamente a propriedade do equipamento (ou parte do lote) para outra empresa."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="font-mono font-semibold text-indigo-600">
            {equipment.code}
          </p>
          <p className="font-semibold text-slate-900">{equipment.name}</p>
          <p className="mt-1 text-slate-500">
            Disponível livre para transferência:{" "}
            <strong>{equipment.available_quantity} un.</strong>
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Carregando empresas...</p>
        ) : companies.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Nenhuma outra empresa cadastrada. Um Administrador precisa cadastrar
            a empresa de destino em <strong>Empresas</strong> primeiro.
          </p>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Empresa de Destino *
              </label>
              <select
                value={toCompanyId}
                onChange={(e) => setToCompanyId(e.target.value)}
                className="input-field"
                required
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {equipment.tracking_type === "bulk" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Quantidade a transferir (máx. {equipment.available_quantity}) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={equipment.available_quantity}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="input-field"
                  required
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Motivo / Observação
              </label>
              <input
                type="text"
                placeholder="Ex: Remanejamento definitivo para filial"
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
              submitting ||
              companies.length === 0 ||
              equipment.available_quantity < 1
            }
          >
            {submitting ? "Transferindo..." : "Confirmar Transferência"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function LoanEquipmentModal({
  open,
  onClose,
  preselectedEquipment,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  preselectedEquipment?: EquipmentWithAvailability | null;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [equipments, setEquipments] = useState<EquipmentWithAvailability[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [equipmentId, setEquipmentId] = useState("");
  const [borrowerCompanyId, setBorrowerCompanyId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [expectedReturnDate, setExpectedReturnDate] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotes("");
    setExpectedReturnDate("");
    setQuantity(1);
    setLoading(true);

    Promise.all([
      apiFetch<{ equipments: EquipmentWithAvailability[] }>("/api/equipments"),
      apiFetch<{ companies: Company[] }>("/api/companies"),
    ])
      .then(([eqRes, compRes]) => {
        const ownAvailable = eqRes.equipments.filter(
          (e) =>
            !e.is_borrowed &&
            e.status === "available" &&
            e.available_quantity > 0
        );
        const otherCompanies = compRes.companies.filter(
          (c) => c.id !== session?.activeCompany?.id
        );
        setEquipments(ownAvailable);
        setCompanies(otherCompanies);
        setEquipmentId(preselectedEquipment?.id || ownAvailable[0]?.id || "");
        setBorrowerCompanyId(otherCompanies[0]?.id ?? "");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Erro ao carregar dados.")
      )
      .finally(() => setLoading(false));
  }, [open, preselectedEquipment, session?.activeCompany?.id]);

  const selectedEq = equipments.find((e) => e.id === equipmentId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!equipmentId || !borrowerCompanyId) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/loans", {
        method: "POST",
        body: JSON.stringify({
          equipment_id: equipmentId,
          borrower_company_id: borrowerCompanyId,
          quantity: selectedEq?.tracking_type === "bulk" ? Number(quantity) : 1,
          expected_return_date: expectedReturnDate
            ? new Date(expectedReturnDate).toISOString()
            : null,
          performed_by: session?.user.fullName,
          notes: notes.trim() || null,
        }),
      });
      onCompleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao registrar empréstimo."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Emprestar Equipamento para Outra Empresa"
      description="A propriedade continua sendo da sua empresa; a empresa destinatária poderá alocar o equipamento até a devolução."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Carregando estoque e empresas...</p>
        ) : companies.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Cadastre pelo menos uma empresa parceira em <strong>Empresas</strong>{" "}
            para realizar empréstimos.
          </p>
        ) : equipments.length === 0 ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            Nenhum equipamento próprio disponível livre no estoque no momento.
          </p>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Equipamento *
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
                    [{eq.code}] {eq.name} ({eq.available_quantity} disp.)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Empresa Destinatária *
                </label>
                <select
                  value={borrowerCompanyId}
                  onChange={(e) => setBorrowerCompanyId(e.target.value)}
                  className="input-field"
                  required
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedEq?.tracking_type === "bulk" ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Quantidade (máx. {selectedEq.available_quantity}) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedEq.available_quantity}
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="input-field"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Previsão de Devolução
                  </label>
                  <input
                    type="date"
                    value={expectedReturnDate}
                    onChange={(e) => setExpectedReturnDate(e.target.value)}
                    className="input-field"
                  />
                </div>
              )}
            </div>

            {selectedEq?.tracking_type === "bulk" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Previsão de Devolução
                </label>
                <input
                  type="date"
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  className="input-field"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações / Termo
              </label>
              <input
                type="text"
                placeholder="Ex: Empréstimo para evento do fim de semana"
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
              submitting || companies.length === 0 || equipments.length === 0
            }
          >
            {submitting ? "Registrando..." : "Confirmar Empréstimo"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
