import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { invalidateSessionCache } from "@/lib/auth/session";
import { getAlocaService } from "@/lib/services";
import { createMemberSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const members = await service.listMembers();
    return NextResponse.json({ members });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createMemberSchema.parse(body);
    const service = await getAlocaService();
    const member = await service.createMember(parsed);
    invalidateSessionCache();
    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
