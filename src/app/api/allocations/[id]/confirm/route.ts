import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { confirmReservationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = confirmReservationSchema.parse(body);
    const service = await getAlocaService();
    const allocation = await service.confirmReservation(id, parsed);
    return NextResponse.json({ allocation });
  } catch (error) {
    return handleApiError(error);
  }
}
