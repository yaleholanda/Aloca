import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const dir = path.join(process.cwd(), "supabase", "migrations");
  const files = [
    "001_initial_schema.sql",
    "002_multi_tenant_rbac_loans.sql",
    "003_initial_admin_seed.sql",
    "004_fix_private_rls_grants.sql",
    "005_user_loans.sql",
    "006_protect_super_admin.sql",
    "007_event_location_hours.sql",
    "008_scheduled_moves.sql",
  ];
  const sql = files
    .map((f) => {
      const full = path.join(dir, f);
      return fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : "";
    })
    .filter(Boolean)
    .join("\n\n");

  return NextResponse.json({
    storage_mode: isSupabaseConfigured() ? "supabase" : "local",
    version: APP_VERSION,
    sql,
  });
}
