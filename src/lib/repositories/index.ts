import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { LocalFileRepository } from "./local-repository";
import { SupabaseRepository } from "./supabase-repository";
import type { AlocaRepository } from "./types";

let localSingleton: LocalFileRepository | null = null;

export async function getRequestRepository(): Promise<AlocaRepository> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    return new SupabaseRepository(supabase);
  }
  if (!localSingleton) {
    localSingleton = new LocalFileRepository();
  }
  return localSingleton;
}
