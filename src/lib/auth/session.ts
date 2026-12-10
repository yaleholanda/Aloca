import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Company,
  CompanyMember,
  SessionContext,
  UserRole,
} from "@/types/domain";
import { getRolePermissions } from "./permissions";

export const ACTIVE_COMPANY_COOKIE = "aloca_company_id";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  companyId: string;
  companyName: string;
  role: UserRole;
  memberships: Array<CompanyMember & { company: Company }>;
}

interface CachedMembershipBundle {
  memberships: Array<CompanyMember & { company_name: string }>;
  companiesMap: Map<string, Company>;
  expiresAt: number;
}

const MEMBERSHIP_CACHE_TTL_MS = 30_000;
const membershipCache = new Map<string, CachedMembershipBundle>();

export function invalidateSessionCache(userId?: string) {
  if (userId) {
    membershipCache.delete(userId);
  } else {
    membershipCache.clear();
  }
}

interface ResolvedAuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

async function resolveAuthUser(
  supabase: SupabaseClient
): Promise<ResolvedAuthUser | null> {
  // Fast path: local asymmetric JWT verification via JWKS (~1ms, zero network roundtrip)
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (!claimsError && claimsData?.claims?.sub) {
    const claims = claimsData.claims as Record<string, unknown>;
    const email = typeof claims.email === "string" ? claims.email : "";
    if (email) {
      const meta =
        (claims.user_metadata as Record<string, unknown> | undefined) ?? {};
      const fullName =
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.name === "string" && meta.name) ||
        email.split("@")[0];
      const avatarUrl =
        typeof meta.avatar_url === "string" ? meta.avatar_url : null;

      return {
        id: String(claims.sub),
        email,
        fullName,
        avatarUrl,
      };
    }
  }

  // Fallback path if claims lacked email or project uses legacy token payload
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return null;
  }

  const fullName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email.split("@")[0];
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) || null;

  return {
    id: user.id,
    email: user.email,
    fullName,
    avatarUrl,
  };
}

type MemberWithCompanyRow = CompanyMember & {
  company: Company | Company[] | null;
};

async function loadUserMemberships(
  supabase: SupabaseClient,
  userId: string,
  forceRefresh: boolean
): Promise<{
  memberships: Array<CompanyMember & { company_name: string }>;
  companiesMap: Map<string, Company>;
}> {
  const now = Date.now();
  if (!forceRefresh) {
    const cached = membershipCache.get(userId);
    if (cached && cached.expiresAt > now) {
      return {
        memberships: cached.memberships,
        companiesMap: cached.companiesMap,
      };
    }
  }

  // Single relational query instead of 2 serial queries (company_members + companies)
  const fetchJoined = async () => {
    const { data } = await supabase
      .from("company_members")
      .select("*, company:companies(*)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: true });
    return (data ?? []) as MemberWithCompanyRow[];
  };

  if (forceRefresh) {
    await supabase.rpc("claim_pending_memberships");
  }

  let rows = await fetchJoined();

  // Only invoke claim_pending_memberships RPC if user has no active companies yet
  // (avoids an extra ~220ms roundtrip on every single request for active users)
  if (rows.length === 0 && !forceRefresh) {
    await supabase.rpc("claim_pending_memberships");
    rows = await fetchJoined();
  }

  const companiesMap = new Map<string, Company>();
  const memberships: Array<CompanyMember & { company_name: string }> = [];

  for (const row of rows) {
    const comp = Array.isArray(row.company) ? row.company[0] : row.company;
    if (!comp) continue;
    companiesMap.set(comp.id, comp);
    const { company: _omit, ...memberFields } = row;
    void _omit;
    memberships.push({
      ...memberFields,
      company_name: comp.name,
    });
  }

  // Cache only when the user actually has memberships so newly invited users activate immediately
  if (memberships.length > 0) {
    membershipCache.set(userId, {
      memberships,
      companiesMap,
      expiresAt: Date.now() + MEMBERSHIP_CACHE_TTL_MS,
    });
  } else {
    membershipCache.delete(userId);
  }

  return { memberships, companiesMap };
}

function buildLocalDemoSession(): SessionContext {
  return {
    authenticated: true,
    storageMode: "local",
    user: {
      id: "local-admin",
      email: "admin@aloca.local",
      fullName: "Administrador Local",
      avatarUrl: null,
    },
    activeCompany: {
      id: "local-company-1",
      name: "Aloca Demo Produções",
      document: "00.000.000/0001-00",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    activeRole: "admin",
    permissions: getRolePermissions("admin"),
    memberships: [
      {
        id: "local-member-1",
        company_id: "local-company-1",
        user_id: "local-admin",
        email: "admin@aloca.local",
        full_name: "Administrador Local",
        role: "admin",
        status: "active",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        company_name: "Aloca Demo Produções",
      },
    ],
    needsOnboarding: false,
  };
}

export async function getSessionContextWithClient(options?: {
  forceRefresh?: boolean;
}): Promise<{
  session: SessionContext | null;
  supabase: SupabaseClient | null;
}> {
  if (!isSupabaseConfigured()) {
    return { session: buildLocalDemoSession(), supabase: null };
  }

  const supabase = await createSupabaseServerClient();
  const user = await resolveAuthUser(supabase);

  if (!user) {
    return { session: null, supabase };
  }

  const { memberships, companiesMap } = await loadUserMemberships(
    supabase,
    user.id,
    Boolean(options?.forceRefresh)
  );

  if (memberships.length === 0) {
    return {
      supabase,
      session: {
        authenticated: true,
        storageMode: "supabase",
        user,
        activeCompany: null,
        activeRole: null,
        permissions: null,
        memberships: [],
        needsOnboarding: true,
      },
    };
  }

  const cookieStore = await cookies();
  const preferredCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value;
  const activeMember =
    memberships.find((m) => m.company_id === preferredCompanyId) ??
    memberships[0];

  const activeCompany = companiesMap.get(activeMember.company_id)!;

  return {
    supabase,
    session: {
      authenticated: true,
      storageMode: "supabase",
      user: {
        ...user,
        fullName: activeMember.full_name || user.fullName,
      },
      activeCompany,
      activeRole: activeMember.role,
      permissions: getRolePermissions(activeMember.role),
      memberships,
      needsOnboarding: false,
    },
  };
}

const getCachedRequestSession = cache(async (): Promise<SessionContext | null> => {
  const { session } = await getSessionContextWithClient();
  return session;
});

/**
 * Resolves the current authenticated user, claims pending email invitations when needed,
 * and resolves their active company + role strictly from company_members.
 */
export async function getSessionContext(options?: {
  forceRefresh?: boolean;
}): Promise<SessionContext | null> {
  if (options?.forceRefresh) {
    const { session } = await getSessionContextWithClient({ forceRefresh: true });
    return session;
  }
  return getCachedRequestSession();
}
