import { getSessionContextWithClient } from "@/lib/auth/session";
import { getRequestRepository } from "@/lib/repositories";
import { SupabaseRepository } from "@/lib/repositories/supabase-repository";
import { AlocaService, DomainError } from "./aloca-service";

export async function getAlocaService(): Promise<AlocaService> {
  const { session, supabase } = await getSessionContextWithClient();

  if (!session || !session.authenticated) {
    throw new DomainError("Sessão expirada. Faça login novamente.", 401);
  }

  if (session.needsOnboarding || !session.activeCompany || !session.activeRole) {
    throw new DomainError(
      "Nenhuma empresa ativa vinculada ao seu usuário. Conclua o cadastro inicial ou peça acesso ao administrador.",
      403
    );
  }

  // Reuse the already initialized Supabase client from session resolution
  const repo = supabase
    ? new SupabaseRepository(supabase)
    : await getRequestRepository();

  return new AlocaService(repo, {
    userId: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    companyId: session.activeCompany.id,
    role: session.activeRole,
  });
}
