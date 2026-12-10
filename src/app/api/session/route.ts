import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import {
  ACTIVE_COMPANY_COOKIE,
  getSessionContext,
  invalidateSessionCache,
} from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";
    const session = await getSessionContext({ forceRefresh });
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }
    return NextResponse.json(session);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext({ forceRefresh: true });
    if (!session || !session.authenticated) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const body = (await request.json()) as { company_id?: string };
    const companyId = body.company_id?.trim();
    if (!companyId) {
      return NextResponse.json(
        { error: "Informe company_id." },
        { status: 400 }
      );
    }

    const allowed = session.memberships.some((m) => m.company_id === companyId);
    if (!allowed) {
      return NextResponse.json(
        { error: "Você não tem acesso a esta empresa." },
        { status: 403 }
      );
    }

    invalidateSessionCache(session.user.id);

    const response = NextResponse.json({ ok: true, company_id: companyId });
    response.cookies.set(ACTIVE_COMPANY_COOKIE, companyId, {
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

export async function DELETE() {
  try {
    invalidateSessionCache();
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.delete(ACTIVE_COMPANY_COOKIE);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
