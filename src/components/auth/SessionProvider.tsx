"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Building2, LogOut, MapPin, RefreshCw } from "lucide-react";
import { getRolePermissions, type RolePermissions } from "@/lib/auth/permissions";
import { clearClientCache } from "@/lib/client-cache";
import { apiFetch } from "@/lib/http";
import type { SessionContext } from "@/types/domain";

interface SessionContextValue {
  session: SessionContext | null;
  permissions: RolePermissions;
  switchCompany: (companyId: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<SessionContext | null>;
}

const DEFAULT_PERMS = getRolePermissions("operator");

const SessionReactContext = createContext<SessionContextValue>({
  session: null,
  permissions: DEFAULT_PERMS,
  switchCompany: async () => {},
  signOut: async () => {},
  refreshSession: async () => null,
});

export function useSession() {
  return useContext(SessionReactContext);
}

function OnboardingGate({
  session,
  onCreated,
  onSignOut,
  onRetry,
}: {
  session: SessionContext;
  onCreated: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onRetry: () => Promise<SessionContext | null>;
}) {
  const [name, setName] = useState("");
  const [document, setDocument] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkingInvite, setCheckingInvite] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRetry() {
    setCheckingInvite(true);
    setInviteFeedback(null);
    setError(null);
    try {
      const updated = await onRetry();
      if (updated && !updated.needsOnboarding && updated.activeCompany) {
        window.location.href = "/";
        return;
      }
      setInviteFeedback(
        `Nenhum convite ativo encontrado ainda para ${session.user.email}. Peça ao Administrador para cadastrar este e-mail em Usuários.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao verificar convite."
      );
    } finally {
      setCheckingInvite(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/onboarding/company", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          document: document.trim() || null,
        }),
      });
      await onCreated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível criar a empresa."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Bem-vindo ao Aloca
            </h1>
            <p className="text-xs text-slate-500">
              Conectado como <strong>{session.user.email}</strong>
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs leading-relaxed text-indigo-950">
          <p className="font-semibold">
            Seu usuário ainda não está vinculado a nenhuma empresa.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-indigo-900">
            <li>
              <strong>Primeiro acesso do sistema?</strong> Cadastre a primeira
              empresa abaixo e você será definido automaticamente como{" "}
              <strong>Administrador</strong>.
            </li>
            <li>
              <strong>Foi convidado por uma empresa?</strong> Peça ao
              Administrador para cadastrar o e-mail{" "}
              <span className="font-mono font-semibold">
                {session.user.email}
              </span>{" "}
              em <em>Usuários</em> e clique em &ldquo;Verificar Convite&rdquo;.
            </li>
          </ul>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nome da Empresa *
            </label>
            <input
              type="text"
              required
              placeholder="Ex: Horizonte Eventos e Locação"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              CNPJ / Documento (opcional)
            </label>
            <input
              type="text"
              placeholder="00.000.000/0001-00"
              value={document}
              onChange={(e) => setDocument(e.target.value)}
              className="input-field"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full"
          >
            <Building2 className="h-4 w-4" />
            {submitting
              ? "Criando empresa..."
              : "Criar Primeira Empresa como Administrador"}
          </button>
        </form>

        {inviteFeedback && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            {inviteFeedback}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={handleRetry}
            disabled={checkingInvite}
            className="btn-secondary text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${checkingInvite ? "animate-spin" : ""}`}
            />
            {checkingInvite ? "Verificando..." : "Verificar Convite"}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-rose-600"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}

export function SessionProvider({
  initialSession,
  children,
}: {
  initialSession: SessionContext | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<SessionContext | null>(initialSession);

  useEffect(() => {
    setSession(initialSession);
  }, [initialSession]);

  const refreshSession = useCallback(async (): Promise<SessionContext | null> => {
    try {
      const next = await apiFetch<SessionContext>("/api/session?refresh=1");
      setSession(next);
      router.refresh();
      return next;
    } catch {
      setSession(null);
      router.push("/login");
      return null;
    }
  }, [router]);

  const switchCompany = useCallback(
    async (companyId: string) => {
      clearClientCache();
      await apiFetch("/api/session", {
        method: "POST",
        body: JSON.stringify({ company_id: companyId }),
      });
      await refreshSession();
      window.location.reload();
    },
    [refreshSession]
  );

  const signOut = useCallback(async () => {
    clearClientCache();
    await fetch("/api/session", { method: "DELETE" });
    setSession(null);
    router.push("/login");
    router.refresh();
  }, [router]);

  const permissions = session?.permissions ?? DEFAULT_PERMS;

  const isAuthRoute = pathname === "/login" || pathname.startsWith("/auth/");
  if (!isAuthRoute && session?.authenticated && session.needsOnboarding) {
    return (
      <SessionReactContext.Provider
        value={{ session, permissions, switchCompany, signOut, refreshSession }}
      >
        <OnboardingGate
          session={session}
          onCreated={async () => {
            await refreshSession();
            window.location.href = "/";
          }}
          onRetry={async () => {
            return refreshSession();
          }}
          onSignOut={signOut}
        />
      </SessionReactContext.Provider>
    );
  }

  return (
    <SessionReactContext.Provider
      value={{ session, permissions, switchCompany, signOut, refreshSession }}
    >
      {children}
    </SessionReactContext.Provider>
  );
}
