"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/http";
import type {
  Company,
  CompanyMember,
  EquipmentWithAvailability,
  LoanBorrowerType,
} from "@/types/domain";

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
  lockedBorrowerType,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  preselectedEquipment?: EquipmentWithAvailability | null;
  lockedBorrowerType?: LoanBorrowerType;
  onCompleted: () => void;
}) {
  const { session } = useSession();
  const [equipments, setEquipments] = useState<EquipmentWithAvailability[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [borrowerType, setBorrowerType] = useState<LoanBorrowerType>(
    lockedBorrowerType ?? "user"
  );
  const [equipmentId, setEquipmentId] = useState("");
  const [borrowerCompanyId, setBorrowerCompanyId] = useState("");
  const [borrowerMemberId, setBorrowerMemberId] = useState("");
  const [customUserName, setCustomUserName] = useState("");
  const [customUserEmail, setCustomUserEmail] = useState("");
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
    setCustomUserName("");
    setCustomUserEmail("");
    setQuantity(1);
    setLoading(true);

    Promise.all([
      apiFetch<{ equipments: EquipmentWithAvailability[] }>("/api/equipments"),
      apiFetch<{ companies: Company[] }>("/api/companies"),
      apiFetch<{ members: CompanyMember[] }>("/api/members"),
    ])
      .then(([eqRes, compRes, memRes]) => {
        const ownAvailable = eqRes.equipments.filter(
          (e) =>
            !e.is_borrowed &&
            e.status === "available" &&
            e.available_quantity > 0
        );
        const otherCompanies = compRes.companies.filter(
          (c) => c.id !== session?.activeCompany?.id
        );
        const activeMembers = memRes.members.filter(
          (m) => m.status !== "inactive"
        );
        setEquipments(ownAvailable);
        setCompanies(otherCompanies);
        setMembers(activeMembers);
        setEquipmentId(preselectedEquipment?.id || ownAvailable[0]?.id || "");
        setBorrowerCompanyId(otherCompanies[0]?.id ?? "");
        setBorrowerMemberId(activeMembers[0]?.id ?? "__custom__");
        setBorrowerType(lockedBorrowerType ?? "user");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Erro ao carregar dados.")
      )
      .finally(() => setLoading(false));
  }, [open, preselectedEquipment, lockedBorrowerType, session?.activeCompany?.id]);

  const selectedEq = equipments.find((e) => e.id === equipmentId);
  const isCustomUser = borrowerMemberId === "__custom__" || members.length === 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!equipmentId) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload =
        borrowerType === "company"
          ? {
              equipment_id: equipmentId,
              borrower_type: "company" as const,
              borrower_company_id: borrowerCompanyId,
              quantity:
                selectedEq?.tracking_type === "bulk" ? Number(quantity) : 1,
              expected_return_date: expectedReturnDate
                ? new Date(expectedReturnDate).toISOString()
                : null,
              performed_by: session?.user.fullName,
              notes: notes.trim() || null,
            }
          : {
              equipment_id: equipmentId,
              borrower_type: "user" as const,
              borrower_member_id: isCustomUser ? null : borrowerMemberId,
              borrower_user_name: isCustomUser ? customUserName.trim() : null,
              borrower_user_email: isCustomUser
                ? customUserEmail.trim() || null
                : null,
              quantity:
                selectedEq?.tracking_type === "bulk" ? Number(quantity) : 1,
              expected_return_date: expectedReturnDate
                ? new Date(expectedReturnDate).toISOString()
                : null,
              performed_by: session?.user.fullName,
              notes: notes.trim() || null,
            };

      await apiFetch("/api/loans", {
        method: "POST",
        body: JSON.stringify(payload),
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

  const canSubmit =
    !submitting &&
    equipments.length > 0 &&
    (borrowerType === "company"
      ? companies.length > 0 && Boolean(borrowerCompanyId)
      : isCustomUser
        ? Boolean(customUserName.trim())
        : Boolean(borrowerMemberId));

  const modalTitle =
    lockedBorrowerType === "company"
      ? "Nova Cessão (Empresa)"
      : lockedBorrowerType === "user"
        ? "Novo Empréstimo (Usuário)"
        : "Empréstimo ou Cessão";

  const modalDescription =
    lockedBorrowerType === "company"
      ? "A propriedade permanece na sua empresa; a empresa destinatária poderá alocar o equipamento até a devolução."
      : lockedBorrowerType === "user"
        ? "Registre o empréstimo para um usuário cadastrado da empresa ou pessoa externa, acompanhando a devolução."
        : "Registre um empréstimo para usuário ou uma cessão temporária para outra empresa.";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      description={modalDescription}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Borrower Type Toggle (shown only when not locked to a specific screen) */}
        {!lockedBorrowerType && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setBorrowerType("user")}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                borrowerType === "user"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Empréstimo (Usuário)
            </button>
            <button
              type="button"
              onClick={() => setBorrowerType("company")}
              className={`rounded-lg py-2 text-xs font-semibold transition ${
                borrowerType === "company"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Cessão (Empresa)
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">
            Carregando estoque, usuários e empresas...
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

            {borrowerType === "company" ? (
              companies.length === 0 ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  Nenhuma outra empresa cadastrada. Um Administrador precisa
                  cadastrar a empresa parceira em <strong>Empresas</strong>, ou
                  selecione <strong>Para Usuário</strong> acima.
                </p>
              ) : (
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
              )
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Usuário Destinatário *
                  </label>
                  <select
                    value={borrowerMemberId}
                    onChange={(e) => setBorrowerMemberId(e.target.value)}
                    className="input-field"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.email})
                      </option>
                    ))}
                    <option value="__custom__">
                      Outro usuário / pessoa externa (digitar nome)
                    </option>
                  </select>
                </div>

                {isCustomUser && (
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Nome do Usuário *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: João Silva (Freelancer)"
                        value={customUserName}
                        onChange={(e) => setCustomUserName(e.target.value)}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        E-mail (opcional)
                      </label>
                      <input
                        type="email"
                        placeholder="joao@email.com"
                        value={customUserEmail}
                        onChange={(e) => setCustomUserEmail(e.target.value)}
                        className="input-field"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Observações / Termo
              </label>
              <input
                type="text"
                placeholder="Ex: Retirado para gravação externa / evento"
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
            disabled={!canSubmit}
          >
            {submitting
              ? "Registrando..."
              : borrowerType === "company"
                ? "Confirmar Cessão"
                : "Confirmar Empréstimo"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
