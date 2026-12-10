import type { UserRole } from "@/types/domain";

export const SUPER_ADMIN_EMAIL = "yale.brasileiro@gmail.com";

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export interface RolePermissions {
  canManageCompanies: boolean;
  canManageUsers: boolean;
  canManageStockLocations: boolean;
  canDelete: boolean;
  canRetireEquipment: boolean;
  canManageEvents: boolean;
  canManageEquipments: boolean;
  canReserve: boolean;
  canAllocate: boolean;
  canTransferBetweenCompanies: boolean;
  canLoanBetweenCompanies: boolean;
  canCheckInPostEvent: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  const isAdmin = role === "admin";
  const isManager = role === "admin" || role === "supervisor";

  return {
    canManageCompanies: isAdmin,
    canManageUsers: isAdmin,
    canManageStockLocations: isAdmin,
    canDelete: isAdmin,
    canRetireEquipment: isAdmin,
    canManageEvents: isManager,
    canManageEquipments: isManager,
    canReserve: isManager,
    canAllocate: isManager,
    canTransferBetweenCompanies: isManager,
    canLoanBetweenCompanies: isManager,
    canCheckInPostEvent: true,
  };
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  operator: "Operador",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin:
    "Acesso total: empresas, usuários, locais de estoque, baixas, exclusões, eventos, reservas, alocações, empréstimos, transferências e conferência.",
  supervisor:
    "Operação gerencial: eventos, equipamentos, reservas, alocações, transferências/empréstimos entre empresas e conferência pós-evento (sem exclusões ou baixas).",
  operator:
    "Operação de campo: visualiza itens reservados e alocados da empresa e realiza conferência/recolhimento após os eventos.",
};
