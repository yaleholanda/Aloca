import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { AppShell } from "@/components/layout/AppShell";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { getSessionContext } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aloca — Controle de Equipamentos em Eventos",
  description:
    "Gestão multi-empresa de inventário, reservas, alocações, empréstimos e conferência pós-evento.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storageMode = isSupabaseConfigured() ? "supabase" : "local";
  const session = await getSessionContext();

  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased">
        <ToastProvider>
          <SessionProvider initialSession={session}>
            <AppShell storageMode={storageMode}>{children}</AppShell>
          </SessionProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
