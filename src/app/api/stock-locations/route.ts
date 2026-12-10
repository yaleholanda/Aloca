import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { createStockLocationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const stock_locations = await service.listStockLocations();
    return NextResponse.json({ stock_locations });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createStockLocationSchema.parse(body);
    const service = await getAlocaService();
    const stock_location = await service.createStockLocation(parsed);
    return NextResponse.json({ stock_location }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
