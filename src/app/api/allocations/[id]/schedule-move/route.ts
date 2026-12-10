import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { scheduleMoveSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = scheduleMoveSchema.parse(body);
    const service = await getAlocaService();
    const scheduled_move = await service.createScheduledMove(id, parsed);
    return NextResponse.json({ scheduled_move }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
