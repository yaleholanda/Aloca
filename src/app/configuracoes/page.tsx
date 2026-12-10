"use client";

import { useEffect, useState } from "react";
import { Check, Cloud, Copy, GitBranch, HardDrive, KeyRound } from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { APP_VERSION } from "@/lib/format";
import { apiFetch } from "@/lib/http";

export default function SettingsPage() {
  const { session } = useSession();
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [sql, setSql] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<{ storage_mode: "supabase" | "local"; sql: string }>("/api/schema")
      .then((res) => {
        setStorageMode(res.storage_mode);
        setSql(res.sql);
      })
      .catch(() => {});
  }, []);

  async function handleCopySql() {
    if (!sql) return;
    await navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Configurações e Sincronização
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Status do banco Supabase, configuração do Login Google (Google
          Workspace) e versionamento Git.
        </p>
      </div>

      {/* Status Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                storageMode === "supabase"
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-amber-50 text-amber-600"
              }`}
            >
              {storageMode === "supabase" ? (
                <Cloud className="h-5 w-5" />
              ) : (
                <HardDrive className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {storageMode === "supabase"
                    ? "Conectado ao Supabase (PostgreSQL Multi-Tenant)"
                    : "Operando em Modo Local"}
                </h2>
                <Badge
                  variant={storageMode === "supabase" ? "emerald" : "amber"}
                >
                  {storageMode === "supabase" ? "Nuvem Ativa" : "Local"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Empresa ativa:{" "}
                <strong>{session?.activeCompany?.name ?? "—"}</strong> • Perfil:{" "}
                <strong>
                  {session?.activeRole ? ROLE_LABELS[session.activeRole] : "—"}
                </strong>
              </p>
            </div>
          </div>

          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700">
            Aloca v{APP_VERSION}
          </span>
        </div>
      </div>

      {/* Google Workspace OAuth Guide */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Ativar Login com Google (Google Workspace) no Supabase
          </h2>
        </div>
        <ol className="mt-4 space-y-2.5 text-sm text-slate-600">
          <li>
            <strong className="text-slate-900">
              1. Google Cloud Console:
            </strong>{" "}
            crie um <em>OAuth Client ID (Web application)</em> em{" "}
            <span className="font-mono text-xs text-indigo-700">
              console.cloud.google.com → APIs &amp; Services → Credentials
            </span>{" "}
            com a URI de redirecionamento autorizada do seu projeto Supabase:
            <pre className="mt-1.5 overflow-x-auto rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-slate-800">
              https://jqygevcothenqfnergtk.supabase.co/auth/v1/callback
            </pre>
          </li>
          <li>
            <strong className="text-slate-900">
              2. Supabase Dashboard → Authentication → Providers → Google:
            </strong>{" "}
            ative o provedor Google e cole o <em>Client ID</em> e o{" "}
            <em>Client Secret</em> gerados.
          </li>
          <li>
            <strong className="text-slate-900">
              3. Supabase → Authentication → URL Configuration:
            </strong>{" "}
            em <em>Redirect URLs</em>, adicione{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              http://localhost:3000/auth/callback
            </code>{" "}
            (e o domínio de produção quando publicar).
          </li>
        </ol>
      </div>

      {/* SQL Migrations */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Migrations SQL (001 + 002)
            </h2>
            <p className="text-xs text-slate-500">
              Já aplicadas no seu projeto Supabase Aloca.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySql}
            className="btn-secondary py-1.5 text-xs"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                SQL Copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar SQL
              </>
            )}
          </button>
        </div>
        <pre className="mt-3 max-h-60 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200">
          {sql || "Carregando SQL..."}
        </pre>
      </div>

      {/* Git Sync */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <GitBranch className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Sincronização Git e Versionamento (SemVer)
          </h2>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
{`git pull origin main
git push origin main --tags`}
        </pre>
      </div>
    </div>
  );
}
