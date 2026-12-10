import { isSupabaseConfigured } from "@/lib/supabase/client";
import { LocalFileRepository } from "./local-repository";
import { SupabaseRepository } from "./supabase-repository";
import type { AlocaRepository } from "./types";

let cachedRepository: AlocaRepository | null = null;

export function getRepository(): AlocaRepository {
  if (cachedRepository) return cachedRepository;

  if (isSupabaseConfigured()) {
    cachedRepository = new SupabaseRepository();
  } else {
    cachedRepository = new LocalFileRepository();
  }

  return cachedRepository;
}
