"use client";

import { useEffect, useState } from "react";
import { Check, Cloud, Copy, GitBranch, HardDrive } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { APP_VERSION } from "@/lib/format";
import { apiFetch } from "@/lib/http";

export default function SettingsPage() {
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
          Conecte o Aloca ao Supabase (PostgreSQL na nuvem) e sincronize o
          código via Git entre computadores.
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
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {storageMode === "supabase"
                    ? "Conectado ao Supabase (PostgreSQL)"
                    : "Operando em Modo Local (.data/aloca.json)"}
                </h2>
                <Badge
                  variant={storageMode === "supabase" ? "emerald" : "amber"}
                >
                  {storageMode === "supabase" ? "Nuvem Ativa" : "Fallback Local"}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {storageMode === "supabase"
                  ? "Todos os computadores conectados ao mesmo projeto Supabase compartilham os dados em tempo real."
                  : "Os dados estão salvos localmente para uso imediato. Configure o .env.local abaixo para sincronizar na nuvem."}
              </p>
            </div>
          </div>

          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700">
            Aloca v{APP_VERSION}
          </span>
        </div>
      </div>

      {/* Supabase Setup Steps */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-semibold text-slate-900">
          Como ativar a sincronização em nuvem (Supabase / PostgreSQL)
        </h2>
        <ol className="mt-4 space-y-3 text-sm text-slate-600">
          <li>
            <strong className="text-slate-900">1. Crie um projeto gratuito</strong>{" "}
            em{" "}
            <span className="font-mono text-xs text-indigo-700">
              https://supabase.com
            </span>
            .
          </li>
          <li>
            <strong className="text-slate-900">
              2. Execute a migration SQL abaixo
            </strong>{" "}
            no menu <em>SQL Editor</em> do Supabase (também salva em{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              supabase/migrations/001_initial_schema.sql
            </code>
            ).
          </li>
          <li>
            <strong className="text-slate-900">
              3. Copie <code className="font-mono text-xs">.env.example</code>{" "}
              para <code className="font-mono text-xs">.env.local</code>
            </strong>{" "}
            e preencha{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              NEXT_PUBLIC_SUPABASE_URL
            </code>{" "}
            e{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>
            . Reinicie o servidor Next.js e o Aloca alternará automaticamente para
            PostgreSQL!
          </li>
        </ol>

        <div className="mt-5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-slate-500">
              supabase/migrations/001_initial_schema.sql
            </span>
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
          <pre className="mt-2 max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200">
            {sql || "Carregando SQL..."}
          </pre>
        </div>
      </div>

      {/* Git Sync Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <GitBranch className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Sincronização Git e Versionamento (SemVer)
          </h2>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          Para acessar e desenvolver o Aloca em outros computadores, conecte o
          repositório local ao seu repositório remoto no GitHub/GitLab:
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
{`git remote add origin https://github.com/SEU_USUARIO/aloca.git
git push -u origin main --tags`}
        </pre>
      </div>
    </div>
  );
}
