import { z } from "zod";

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
    base_location: z.string().trim().min(1).max(120).default("Depósito Central"),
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
  base_location: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  performed_by: z.string().trim().max(100).optional(),
});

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
});

export const updateLocationSchema = createLocationSchema.partial();

export const allocateEquipmentSchema = z.object({
  equipment_id: z.string().min(1, "Equipamento é obrigatório"),
  event_id: z.string().min(1, "Evento é obrigatório"),
  location_id: z.string().min(1, "Local inicial no evento é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").default(1),
  performed_by: z.string().trim().min(1, "Informe o responsável").max(100).default("Operador"),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const moveLocationSchema = z.object({
  to_location_id: z.string().min(1, "Local de destino é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().min(1, "Informe o responsável").max(100).default("Operador"),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const transferEventSchema = z.object({
  to_event_id: z.string().min(1, "Evento de destino é obrigatório"),
  to_location_id: z.string().min(1, "Local de destino é obrigatório"),
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().min(1, "Informe o responsável").max(100).default("Operador"),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const returnAllocationSchema = z.object({
  quantity: z.coerce.number().int().min(1, "Quantidade mínima é 1").optional(),
  performed_by: z.string().trim().min(1, "Informe o responsável").max(100).default("Operador"),
  notes: z.string().trim().max(500).optional().nullable(),
});
