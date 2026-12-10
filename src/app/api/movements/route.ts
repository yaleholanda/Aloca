import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const equipmentId = searchParams.get("equipmentId") || undefined;
    const eventId = searchParams.get("eventId") || undefined;
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;

    const service = await getAlocaService();
    const movements = await service.listMovementLogs({
      equipmentId,
      eventId,
      limit: Number.isFinite(limit) ? limit : undefined,
    });

    return NextResponse.json({ movements });
  } catch (error) {
    return handleApiError(error);
  }
}
