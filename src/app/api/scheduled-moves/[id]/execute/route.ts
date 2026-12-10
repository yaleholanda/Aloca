import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { executeScheduledMoveSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = executeScheduledMoveSchema.parse(body);
    const service = await getAlocaService();
    const scheduled_move = await service.executeScheduledMove(id, parsed);
    return NextResponse.json({ scheduled_move });
  } catch (error) {
    return handleApiError(error);
  }
}
