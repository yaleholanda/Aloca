import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SupabaseRepository } from "./supabase-repository";
import type { AlocaRepository } from "./types";

let localSingleton: AlocaRepository | null = null;

export async function getRequestRepository(): Promise<AlocaRepository> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    return new SupabaseRepository(supabase);
  }
  if (!localSingleton) {
    const { LocalFileRepository } = await import("./local-repository");
    localSingleton = new LocalFileRepository();
  }
  return localSingleton;
}
