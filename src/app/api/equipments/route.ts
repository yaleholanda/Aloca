import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { createEquipmentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const equipments = await service.listEquipmentsWithAvailability();
    return NextResponse.json({ equipments });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createEquipmentSchema.parse(body);
    const service = await getAlocaService();
    const equipment = await service.createEquipment(parsed);
    return NextResponse.json({ equipment }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
