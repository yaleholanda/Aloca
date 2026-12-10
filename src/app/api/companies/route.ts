import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { invalidateSessionCache } from "@/lib/auth/session";
import { getAlocaService } from "@/lib/services";
import { createCompanySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const companies = await service.listCompanies();
    return NextResponse.json({ companies });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createCompanySchema.parse(body);
    const service = await getAlocaService();
    const company = await service.createCompany(parsed);
    invalidateSessionCache();
    return NextResponse.json({ company }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
