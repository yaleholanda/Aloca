import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const service = await getAlocaService();
    const scheduled_move = await service.cancelScheduledMove(id);
    return NextResponse.json({ scheduled_move });
  } catch (error) {
    return handleApiError(error);
  }
}
