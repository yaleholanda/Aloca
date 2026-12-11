import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const data = await service.getPendencies();
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
