import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { transferCompanySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = transferCompanySchema.parse(body);
    const service = await getAlocaService();
    const result = await service.transferEquipmentToCompany(id, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
