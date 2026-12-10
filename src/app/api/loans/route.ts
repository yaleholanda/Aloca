import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { getAlocaService } from "@/lib/services";
import { createLoanSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const service = await getAlocaService();
    const loans = await service.listLoans();
    return NextResponse.json({ loans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createLoanSchema.parse(body);
    const service = await getAlocaService();
    const loan = await service.createLoan(parsed);
    return NextResponse.json({ loan }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
