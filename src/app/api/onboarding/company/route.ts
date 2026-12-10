import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import {
  ACTIVE_COMPANY_COOKIE,
  getSessionContext,
  invalidateSessionCache,
} from "@/lib/auth/session";
import { getRequestRepository } from "@/lib/repositories";
import { createCompanySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session || !session.authenticated) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createCompanySchema.parse(body);

    const repo = await getRequestRepository();
    const company = await repo.createCompanyWithAdmin({
      name: parsed.name,
      document: parsed.document ?? null,
      adminUserId: session.user.id,
      adminEmail: session.user.email,
      adminFullName: session.user.fullName,
    });

    invalidateSessionCache(session.user.id);

    const response = NextResponse.json({ company }, { status: 201 });
    response.cookies.set(ACTIVE_COMPANY_COOKIE, company.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
