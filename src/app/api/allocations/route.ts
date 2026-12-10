import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { allocateEquipmentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = allocateEquipmentSchema.parse(body);
    const service = await getAlocaService();
    const allocation = await service.allocateEquipment(parsed);
    return NextResponse.json({ allocation }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
