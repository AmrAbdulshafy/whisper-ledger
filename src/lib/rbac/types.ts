export type OrganizationRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'accountant'
  | 'cashier'
  | 'inventory_clerk'
  | 'viewer';

export type PermissionKey =
  | 'dashboard.view'
  | 'products.view'
  | 'products.create'
  | 'products.update'
  | 'products.archive'
  | 'products.view_cost'
  | 'inventory.view'
  | 'inventory.receive'
  | 'inventory.adjust'
  | 'inventory.view_movements'
  | 'customers.view'
  | 'customers.create'
  | 'customers.update'
  | 'customers.archive'
  | 'customers.view_balance'
  | 'sales.view'
  | 'sales.create'
  | 'sales.update'
  | 'sales.void'
  | 'sales.view_all'
  | 'sales.view_own'
  | 'expenses.view'
  | 'expenses.create'
  | 'expenses.update'
  | 'expenses.void'
  | 'payments.view'
  | 'payments.create'
  | 'payments.update'
  | 'payments.reverse'
  | 'ledger.view'
  | 'ledger.export'
  | 'reports.view'
  | 'reports.export'
  | 'users.view'
  | 'users.invite'
  | 'users.update_role'
  | 'users.remove'
  | 'settings.view'
  | 'settings.update'
  | 'audit_logs.view';

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  userEmail: string;
  fullName?: string;
  role: OrganizationRole;
  status: 'active' | 'invited' | 'suspended';
  joinedAt: string;
}

export interface RoleDefinition {
  id: OrganizationRole;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  isSystem: boolean;
  permissions: PermissionKey[];
}
