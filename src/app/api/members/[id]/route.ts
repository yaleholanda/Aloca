import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { invalidateSessionCache } from "@/lib/auth/session";
import { getAlocaService } from "@/lib/services";
import { updateMemberSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateMemberSchema.parse(body);
    const service = await getAlocaService();
    const member = await service.updateMember(id, parsed);
    invalidateSessionCache();
    return NextResponse.json({ member });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const service = await getAlocaService();
    await service.deleteMember(id);
    invalidateSessionCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
