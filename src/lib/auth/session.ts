import { cookies } from "next/headers";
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

/**
 * Resolves the current authenticated user, claims pending email invitations,
 * and resolves their active company + role strictly from company_members.
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  if (!isSupabaseConfigured()) {
    // Local fallback demo session (Admin)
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

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user || !user.email) {
    return null;
  }

  // Activate any pending invitation matching this user's verified email
  await supabase.rpc("claim_pending_memberships");

  const { data: memberRows } = await supabase
    .from("company_members")
    .select("*")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true });

  const activeMembers = (memberRows ?? []) as CompanyMember[];

  const fullName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email.split("@")[0];
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) || null;

  if (activeMembers.length === 0) {
    return {
      authenticated: true,
      storageMode: "supabase",
      user: {
        id: user.id,
        email: user.email,
        fullName,
        avatarUrl,
      },
      activeCompany: null,
      activeRole: null,
      permissions: null,
      memberships: [],
      needsOnboarding: true,
    };
  }

  const companyIds = activeMembers.map((m) => m.company_id);
  const { data: companyRows } = await supabase
    .from("companies")
    .select("*")
    .in("id", companyIds);

  const companiesMap = new Map(
    ((companyRows ?? []) as Company[]).map((c) => [c.id, c])
  );

  const membershipsWithCompany = activeMembers
    .map((m) => {
      const comp = companiesMap.get(m.company_id);
      if (!comp) return null;
      return {
        ...m,
        company_name: comp.name,
      };
    })
    .filter((m): m is CompanyMember & { company_name: string } => m !== null);

  if (membershipsWithCompany.length === 0) {
    return {
      authenticated: true,
      storageMode: "supabase",
      user: { id: user.id, email: user.email, fullName, avatarUrl },
      activeCompany: null,
      activeRole: null,
      permissions: null,
      memberships: [],
      needsOnboarding: true,
    };
  }

  const cookieStore = await cookies();
  const preferredCompanyId = cookieStore.get(ACTIVE_COMPANY_COOKIE)?.value;
  const activeMember =
    membershipsWithCompany.find((m) => m.company_id === preferredCompanyId) ??
    membershipsWithCompany[0];

  const activeCompany = companiesMap.get(activeMember.company_id)!;

  return {
    authenticated: true,
    storageMode: "supabase",
    user: {
      id: user.id,
      email: user.email,
      fullName: activeMember.full_name || fullName,
      avatarUrl,
    },
    activeCompany,
    activeRole: activeMember.role,
    permissions: getRolePermissions(activeMember.role),
    memberships: membershipsWithCompany,
    needsOnboarding: false,
  };
}
