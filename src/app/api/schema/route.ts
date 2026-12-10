import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { APP_VERSION } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const migrationPath = path.join(
    process.cwd(),
    "supabase",
    "migrations",
    "001_initial_schema.sql"
  );
  const sql = fs.existsSync(migrationPath)
    ? fs.readFileSync(migrationPath, "utf-8")
    : "";

  return NextResponse.json({
    storage_mode: isSupabaseConfigured() ? "supabase" : "local",
    version: APP_VERSION,
    sql,
  });
}
