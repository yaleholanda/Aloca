import type { EventRecord, EventStatus } from "@/types/domain";

/**
 * Computes the effective lifecycle status of an event based on the current timestamp:
 * - "cancelled" and "completed" remain unchanged.
 * - If status is "planned" and now is inside [start_date, end_date] -> "active" (Em Andamento).
 * - If status is "planned" or "active" and now > end_date -> "completed" (Concluído; awaiting return if equipment remains).
 */
export function resolveEffectiveEventStatus(
  event: Pick<EventRecord, "status" | "start_date" | "end_date">,
  now: Date = new Date()
): EventStatus {
  if (event.status === "cancelled" || event.status === "completed") {
    return event.status;
  }

  const nowMs = now.getTime();
  const startMs = new Date(event.start_date).getTime();
  const endMs = new Date(event.end_date).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return event.status;
  }

  if (nowMs > endMs) {
    return "completed";
  }

  if (event.status === "planned" && nowMs >= startMs && nowMs <= endMs) {
    return "active";
  }

  return event.status;
}

/**
 * Returns true when an event is already completed but still has reserved or
 * allocated equipment pending post-event check-in/return.
 */
export function isEventAwaitingReturn(
  status: EventStatus,
  pendingReturnUnits: number
): boolean {
  return status === "completed" && pendingReturnUnits > 0;
}
