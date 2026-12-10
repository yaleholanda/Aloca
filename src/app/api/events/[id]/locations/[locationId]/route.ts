import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { updateLocationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; locationId: string }> }
) {
  try {
    const { id, locationId } = await context.params;
    const body = await request.json();
    const parsed = updateLocationSchema.parse(body);
    const service = await getAlocaService();
    const location = await service.updateEventLocation(id, locationId, parsed);
    return NextResponse.json({ location });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; locationId: string }> }
) {
  try {
    const { id, locationId } = await context.params;
    const service = await getAlocaService();
    await service.deleteEventLocation(id, locationId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
