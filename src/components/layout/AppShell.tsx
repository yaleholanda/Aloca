"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  Building2,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  Handshake,
  HardDrive,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Warehouse,
} from "lucide-react";
import { useSession } from "@/components/auth/SessionProvider";
import { Badge } from "@/components/ui/Badge";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { prefetchUrl } from "@/lib/client-cache";
import { APP_VERSION } from "@/lib/format";

const ROUTE_PREFETCH_API: Record<string, string> = {
  "/": "/api/dashboard",
  "/eventos": "/api/events",
  "/equipamentos": "/api/equipments",
  "/pendencias": "/api/pendencies",
  "/emprestimos": "/api/loans",
  "/emprestimos-usuarios": "/api/loans",
  "/movimentacoes": "/api/movements?limit=200",
  "/estoques": "/api/stock-locations",
  "/empresas": "/api/companies",
  "/usuarios": "/api/members",
};

export function AppShell({
  storageMode,
  children,
}: {
  storageMode: "supabase" | "local";
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { session, permissions, switchCompany, signOut } = useSession();
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("aloca_sidebar_collapsed");
      if (saved) {
        setCollapsedSections(JSON.parse(saved) as Record<string, boolean>);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function saveCollapsedState(next: Record<string, boolean>) {
    try {
      window.localStorage.setItem(
        "aloca_sidebar_collapsed",
        JSON.stringify(next)
      );
    } catch {
      // ignore storage errors
    }
  }

  function toggleSection(title: string) {
    setCollapsedSections((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      saveCollapsedState(next);
      return next;
    });
  }

  const isActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  const navSections = [
    {
      title: "Operação",
      items: [
        {
          href: "/",
          label: "Dashboard",
          shortLabel: "Início",
          icon: LayoutDashboard,
          show: true,
        },
        {
          href: "/eventos",
          label: "Eventos",
          shortLabel: "Eventos",
          icon: CalendarRange,
          show: true,
        },
        {
          href: "/equipamentos",
          label:
            session?.activeRole === "operator"
              ? "Reservados / Alocados"
              : "Equipamentos",
          shortLabel: "Equip.",
          icon: Boxes,
          show: true,
        },
        {
          href: "/pendencias",
          label: "Pendências",
          shortLabel: "Pendên.",
          icon: ClipboardCheck,
          show: true,
        },
      ],
    },
    {
      title: "Circulação & Auditoria",
      items: [
        {
          href: "/emprestimos",
          label: "Cessão",
          shortLabel: "Cessão",
          icon: Handshake,
          show: permissions.canLoanBetweenCompanies,
        },
        {
          href: "/emprestimos-usuarios",
          label: "Empréstimo",
          shortLabel: "Emprést.",
          icon: UserCheck,
          show: permissions.canLoanBetweenCompanies,
        },
        {
          href: "/movimentacoes",
          label: "Movimentações",
          shortLabel: "Histórico",
          icon: ArrowLeftRight,
          show: true,
        },
      ],
    },
    {
      title: "Administração",
      items: [
        {
          href: "/estoques",
          label: "Locais de Estoque",
          shortLabel: "Estoques",
          icon: Warehouse,
          show: permissions.canManageStockLocations,
        },
        {
          href: "/empresas",
          label: "Empresas",
          shortLabel: "Empresas",
          icon: Building2,
          show: permissions.canManageCompanies,
        },
        {
          href: "/usuarios",
          label: "Usuários",
          shortLabel: "Usuários",
          icon: Users,
          show: permissions.canManageUsers,
        },
        {
          href: "/configuracoes",
          label: "Configurações",
          shortLabel: "Config",
          icon: Settings,
          show: true,
        },
      ],
    },
  ]
    .map((section) => ({
      ...section,
      items: section.items.filter((i) => i.show),
    }))
    .filter((section) => section.items.length > 0);

  // Ao navegar para outra rota (ex.: clique em card/link interno), expande automaticamente o bloco destino
  useEffect(() => {
    if (prevPathnameRef.current !== null && prevPathnameRef.current !== pathname) {
      const targetSection = navSections.find((section) =>
        section.items.some((item) =>
          item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`)
        )
      );
      if (targetSection) {
        setCollapsedSections((prev) => {
          if (!prev[targetSection.title]) return prev;
          const next = { ...prev, [targetSection.title]: false };
          saveCollapsedState(next);
          return next;
        });
      }
    }
    prevPathnameRef.current = pathname;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Fullscreen layout for Login / Auth routes
  if (pathname === "/login" || pathname.startsWith("/auth/")) {
    return <>{children}</>;
  }

  const mobileNavItems = navSections
    .flatMap((s) => s.items)
    .slice(0, 5);

  const roleBadgeVariant =
    session?.activeRole === "admin"
      ? "indigo"
      : session?.activeRole === "supervisor"
        ? "sky"
        : "emerald";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex print:hidden">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-bold leading-tight tracking-tight text-slate-900">
                Aloca
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                v{APP_VERSION}
              </span>
            </div>
            <p className="text-[11px] leading-tight text-slate-500">
              Equipamentos em Eventos
            </p>
            <p className="mt-0.5 text-[10px] font-medium leading-tight text-slate-400">
              Praticum Software
            </p>
          </div>
        </div>

        {/* Active Company Switcher / Indicator */}
        {session?.activeCompany && (
          <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Empresa Ativa
            </p>
            {session.memberships.length > 1 ? (
              <select
                aria-label="Selecionar empresa ativa"
                value={session.activeCompany.id}
                onChange={(e) => switchCompany(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
              >
                {session.memberships.map((m) => (
                  <option key={m.company_id} value={m.company_id}>
                    {m.company_name} ({ROLE_LABELS[m.role]})
                  </option>
                ))}
              </select>
            ) : (
              <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                {session.activeCompany.name}
              </p>
            )}
            {session.activeRole && (
              <div className="mt-2">
                <Badge variant={roleBadgeVariant}>
                  <ShieldCheck className="h-3 w-3" />
                  {ROLE_LABELS[session.activeRole]}
                </Badge>
              </div>
            )}
          </div>
        )}

        <nav className="flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
          {navSections.map((section) => {
            const hasActiveChild = section.items.some((item) =>
              isActive(item.href)
            );
            const isCollapsed = Boolean(collapsedSections[section.title]);

            return (
              <div key={section.title}>
                <button
                  type="button"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={!isCollapsed}
                  className={`mb-1 flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-[10px] font-semibold uppercase tracking-wider transition hover:bg-slate-100 ${
                    isCollapsed && hasActiveChild
                      ? "bg-indigo-50/70 text-indigo-700 hover:bg-indigo-50"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {isCollapsed && hasActiveChild && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-indigo-600"
                        aria-hidden="true"
                      />
                    )}
                    {section.title}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      isCollapsed ? "-rotate-90" : ""
                    }`}
                  />
                </button>
                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onMouseEnter={() => {
                            const apiUrl = ROUTE_PREFETCH_API[item.href];
                            if (apiUrl) prefetchUrl(apiUrl);
                          }}
                          onFocus={() => {
                            const apiUrl = ROUTE_PREFETCH_API[item.href];
                            if (apiUrl) prefetchUrl(apiUrl);
                          }}
                          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${
                            active
                              ? "bg-indigo-50 text-indigo-700"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 ${
                              active ? "text-indigo-600" : "text-slate-400"
                            }`}
                          />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-slate-200 p-3.5">
          {session?.user && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {session.user.fullName}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {session.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                title="Sair"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}

          <Link
            href="/configuracoes"
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] transition ${
              storageMode === "supabase"
                ? "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50"
                : "border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-50"
            }`}
          >
            {storageMode === "supabase" ? (
              <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <HardDrive className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            )}
            <span className="truncate font-semibold">
              {storageMode === "supabase" ? "Supabase Cloud" : "Modo Local"}
            </span>
          </Link>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden print:hidden">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <MapPin className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-sm font-bold leading-tight text-slate-900">
              {session?.activeCompany?.name || "Aloca"}
            </span>
            {session?.activeRole && (
              <span className="text-[10px] font-medium text-indigo-600">
                {ROLE_LABELS[session.activeRole]}
              </span>
            )}
          </div>
        </Link>
        <div className="flex items-center gap-2">
          {session && (
            <button
              type="button"
              onClick={signOut}
              className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-20 lg:pb-10 lg:pl-64 print:pb-0 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white lg:hidden print:hidden">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium ${
                active ? "text-indigo-600" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
