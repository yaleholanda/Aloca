import { getRepository } from "@/lib/repositories";
import { AlocaService } from "./aloca-service";

export function getAlocaService(): AlocaService {
  return new AlocaService(getRepository());
}
