import { z } from "zod";

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, "Nome da empresa é obrigatório").max(160),
  document: z.string().trim().max(40).optional().nullable(),
});

export const updateCompanySchema = createCompanySchema.partial();

export const createMemberSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido").max(180),
  full_name: z.string().trim().min(2, "Nome completo é obrigatório").max(140),
  role: z.enum(["admin", "supervisor", "operator"]),
});

export const updateMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(140).optional(),
  role: z.enum(["admin", "supervisor", "operator"]).optional(),
  status: z.enum(["active", "invited", "inactive"]).optional(),
});

export const createStockLocationSchema = z.object({
  name: z.string().trim().min(2, "Nome do local de estoque é obrigatório").max(120),
  address: z.string().trim().max(240).optional().nullable(),
  description: z.string().trim().max(400).optional().nullable(),
});

export const updateStockLocationSchema = createStockLocationSchema.partial();

export const createEquipmentSchema = z
  .object({
    code: z.string().trim().min(1, "Código/Patrimônio é obrigatório").max(60),
    name: z.string().trim().min(2, "Nome do equipamento é obrigatório").max(160),
    category: z.string().trim().min(1, "Categoria é obrigatória").max(80),
    tracking_type: z.enum(["unique", "bulk"]),
    serial_number: z.string().trim().max(100).optional().nullable(),
    total_quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1"),
    status: z.enum(["available", "maintenance", "retired"]).default("available"),
    brand: z.string().trim().max(80).optional().nullable(),
    model: z.string().trim().max(80).optional().nullable(),
    stock_location_id: z.string().optional().nullable(),
    base_location: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
  })
  .refine(
    (data) => data.tracking_type === "bulk" || data.total_quantity === 1,
    {
      message: "Equipamentos únicos devem ter quantidade total igual a 1.",
      path: ["total_quantity"],
    }
  );

export const updateEquipmentSchema = z.object({
  code: z.string().trim().min(1).max(60).optional(),
  name: z.string().trim().min(2).max(160).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  tracking_type: z.enum(["unique", "bulk"]).optional(),
  serial_number: z.string().trim().max(100).optional().nullable(),
  total_quantity: z.coerce.number().int().min(1).optional(),
  status: z.enum(["available", "maintenance", "retired"]).optional(),
  brand: z.string().trim().max(80).optional().nullable(),
  model: z.string().trim().max(80).optional().nullable(),
  stock_location_id: z.string().optional().nullable(),
  base_location: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  performed_by: z.string().trim().max(100).optional(),
});

const timeField = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use o formato HH:MM (ex: 08:00)")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

export const createEventSchema = z
  .object({
    name: z.string().trim().min(2, "Nome do evento é obrigatório").max(160),
    client_name: z.string().trim().max(120).optional().nullable(),
    venue_name: z.string().trim().min(2, "Local/Espaço do evento é obrigatório").max(160),
    start_date: z.string().min(1, "Data de início é obrigatória"),
    end_date: z.string().min(1, "Data de término é obrigatória"),
    status: z.enum(["planned", "active", "completed", "cancelled"]).default("planned"),
    notes: z.string().trim().max(1000).optional().nullable(),
    initial_locations: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100),
          description: z.string().trim().max(250).optional().nullable(),
          responsible_person: z.string().trim().max(100).optional().nullable(),
          operating_start_time: timeField,
          operating_end_time: timeField,
          operating_hours_notes: z.string().trim().max(160).optional().nullable(),
        })
      )
      .optional(),
  })
  .refine(
    (data) => new Date(data.end_date).getTime() >= new Date(data.start_date).getTime(),
    {
      message: "A data de término não pode ser anterior à data de início.",
      path: ["end_date"],
    }
  );

export const updateEventSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  client_name: z.string().trim().max(120).optional().nullable(),
  venue_name: z.string().trim().min(2).max(160).optional(),
  start_date: z.string().min(1).optional(),
  end_date: z.string().min(1).optional(),
  status: z.enum(["planned", "active", "completed", "cancelled"]).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const createLocationSchema = z.object({
  name: z.string().trim().min(1, "Nome do local/setor é obrigatório").max(100),
  description: z.string().trim().max(250).optional().nullable(),
  responsible_person: z.string().trim().max(100).optional().nullable(),
  operating_start_time: timeField,
  operating_end_time: timeField,
  operating_hours_notes: z.string().trim().max(160).optional().nullable(),
});

export const updateLocationSchema = createLocationSchema.partial();

export const allocateEquipmentSchema = z.object({
  equipment_id: z.string().min(1, "Equipamento é obrigatório"),
  event_id: z.string().min(1, "Evento é obrigatório"),
  location_id: z.string().min(1, "Local inicial no evento é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").default(1),
  mode: z.enum(["reserve", "allocate"]).default("allocate"),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const confirmReservationSchema = z.object({
  to_location_id: z.string().optional(),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const moveLocationSchema = z.object({
  to_location_id: z.string().min(1, "Local de destino é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const scheduleMoveSchema = z.object({
  to_location_id: z.string().min(1, "Local de destino é obrigatório"),
  scheduled_for: z.string().min(1, "Data e hora do agendamento são obrigatórias"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const executeScheduledMoveSchema = z.object({
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const transferEventSchema = z.object({
  to_event_id: z.string().min(1, "Evento de destino é obrigatório"),
  to_location_id: z.string().min(1, "Local de destino é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const returnAllocationSchema = z.object({
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  return_condition: z.enum(["ok", "damaged", "missing_parts"]).default("ok"),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const transferCompanySchema = z.object({
  to_company_id: z.string().min(1, "Empresa de destino é obrigatória"),
  quantity: z.coerce.number().int().min(1).optional(),
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createLoanSchema = z
  .object({
    equipment_id: z.string().min(1, "Equipamento é obrigatório"),
    borrower_type: z.enum(["company", "user"]).default("company"),
    borrower_company_id: z.string().optional().nullable(),
    borrower_member_id: z.string().optional().nullable(),
    borrower_user_name: z.string().trim().max(140).optional().nullable(),
    borrower_user_email: z
      .string()
      .trim()
      .email("E-mail inválido")
      .max(180)
      .optional()
      .nullable()
      .or(z.literal("")),
    quantity: z.coerce.number().int().min(1).default(1),
    expected_return_date: z.string().optional().nullable(),
    performed_by: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (data) =>
      data.borrower_type === "company"
        ? Boolean(data.borrower_company_id?.trim())
        : Boolean(
            data.borrower_member_id?.trim() || data.borrower_user_name?.trim()
          ),
    {
      message:
        "Informe a empresa destinatária ou o usuário que receberá o empréstimo.",
      path: ["borrower_company_id"],
    }
  );

export const returnLoanSchema = z.object({
  performed_by: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional().nullable(),
});
