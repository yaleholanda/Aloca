import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DomainError } from "@/lib/services/aloca-service";

export function handleApiError(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Dados inválidos.",
        issues: error.issues,
      },
      { status: 400 }
    );
  }

  const message =
    error instanceof Error ? error.message : "Erro interno no servidor.";
  return NextResponse.json({ error: message }, { status: 500 });
}
