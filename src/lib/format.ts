import type {
  AllocationStatus,
  EquipmentStatus,
  EventStatus,
  MovementAction,
  ReturnCondition,
  TrackingType,
} from "@/types/domain";

export const APP_VERSION = "0.2.0";

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function toDateTimeLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  available: "Operacional",
  maintenance: "Manutenção",
  retired: "Baixado",
};

export const TRACKING_TYPE_LABELS: Record<TrackingType, string> = {
  unique: "Único (Patrimônio)",
  bulk: "Lote (Quantidade)",
};

export const EVENT_STATUS_LABELS: Record<EventStatus, string> = {
  planned: "Planejado",
  active: "Em Andamento",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export const ALLOCATION_STATUS_LABELS: Record<AllocationStatus, string> = {
  reserved: "Reservado",
  allocated: "Alocado",
  returned: "Recolhido",
};

export const RETURN_CONDITION_LABELS: Record<ReturnCondition, string> = {
  ok: "OK — Sem avarias",
  damaged: "Avariado / Manutenção",
  missing_parts: "Faltando acessórios",
};

export const MOVEMENT_ACTION_LABELS: Record<MovementAction, string> = {
  reserve: "Reserva em Evento",
  allocate: "Alocação em Evento",
  move_location: "Troca de Local",
  transfer_event: "Transferência entre Eventos",
  return: "Conferência / Recolhimento",
  status_change: "Alteração de Status",
  retire: "Baixa Patrimonial",
  transfer_company: "Transferência entre Empresas",
  loan_out: "Empréstimo para Empresa",
  loan_return: "Devolução de Empréstimo",
};

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
