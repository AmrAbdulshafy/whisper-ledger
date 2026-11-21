import { OrganizationRole, PermissionKey, RoleDefinition } from './types';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'dashboard.view',
  'products.view',
  'products.create',
  'products.update',
  'products.archive',
  'products.view_cost',
  'inventory.view',
  'inventory.receive',
  'inventory.adjust',
  'inventory.view_movements',
  'customers.view',
  'customers.create',
  'customers.update',
  'customers.archive',
  'customers.view_balance',
  'sales.view',
  'sales.create',
  'sales.update',
  'sales.void',
  'sales.view_all',
  'sales.view_own',
  'expenses.view',
  'expenses.create',
  'expenses.update',
  'expenses.void',
  'payments.view',
  'payments.create',
  'payments.update',
  'payments.reverse',
  'ledger.view',
  'ledger.export',
  'reports.view',
  'reports.export',
  'users.view',
  'users.invite',
  'users.update_role',
  'users.remove',
  'settings.view',
  'settings.update',
  'audit_logs.view',
];

export const ROLE_DEFINITIONS: Record<OrganizationRole, RoleDefinition> = {
  owner: {
    id: 'owner',
    name: 'Owner',
    nameAr: 'مالك النشاط',
    description: 'Full organization control, member management, all business modules, financial corrections.',
    descriptionAr: 'صلاحيات كاملة لإدارة المنشأة، الأعضاء، العمليات المالية، والنسخ الاحتياطي.',
    isSystem: true,
    permissions: ALL_PERMISSIONS,
  },
  admin: {
    id: 'admin',
    name: 'Administrator',
    nameAr: 'مدير تنفيذي',
    description: 'Full operational control, catalog, sales, expenses, reports, and inviting users.',
    descriptionAr: 'إدارة تشغيلية شاملة للمنتجات والمبيعات والمصاريف ودعوة الموظفين.',
    isSystem: true,
    permissions: ALL_PERMISSIONS.filter(
      (p) => !['users.remove'].includes(p) // Admins cannot delete Owner or demote Owner
    ),
  },
  manager: {
    id: 'manager',
    name: 'Manager',
    nameAr: 'مدير فرع / تشغيل',
    description: 'Operational catalog management, sales, customer debt view, inventory adjustments, and reports.',
    descriptionAr: 'إدارة المنتجات والمخزون والمبيعات والعملاء والاطلاع على تقارير الأداء.',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'products.view',
      'products.create',
      'products.update',
      'products.view_cost',
      'inventory.view',
      'inventory.receive',
      'inventory.adjust',
      'inventory.view_movements',
      'customers.view',
      'customers.create',
      'customers.update',
      'customers.view_balance',
      'sales.view',
      'sales.create',
      'sales.update',
      'sales.view_all',
      'expenses.view',
      'reports.view',
    ],
  },
  accountant: {
    id: 'accountant',
    name: 'Accountant',
    nameAr: 'محاسب مالي',
    description: 'Financial ledger, sales, expenses, payments, reconciliation, and data exports.',
    descriptionAr: 'الاطلاع على السجل المالي، المبيعات والمصاريف والتحصيلات وتصدير البيانات.',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'products.view',
      'products.view_cost',
      'customers.view',
      'customers.view_balance',
      'sales.view',
      'sales.view_all',
      'expenses.view',
      'expenses.create',
      'expenses.update',
      'expenses.void',
      'payments.view',
      'payments.create',
      'payments.update',
      'payments.reverse',
      'ledger.view',
      'ledger.export',
      'reports.view',
      'reports.export',
    ],
  },
  cashier: {
    id: 'cashier',
    name: 'Cashier',
    nameAr: 'كاشير / نقطة بيع',
    description: 'Record sales, voice input, view customers, and register customer payments.',
    descriptionAr: 'تسجيل المبيعات صوتياً ويدوياً، الاطلاع على قائمة العملاء وتسجيل الدفعات.',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'products.view',
      'customers.view',
      'customers.create',
      'sales.view',
      'sales.create',
      'sales.view_own',
      'payments.view',
      'payments.create',
    ],
  },
  inventory_clerk: {
    id: 'inventory_clerk',
    name: 'Inventory Clerk',
    nameAr: 'أمين مخزن',
    description: 'View products, receive stock, adjust quantities with reason, and track movements.',
    descriptionAr: 'استلام البضائع، تعديل المخزون مع ذكر السبب، ومتابعة حركة الأصناف.',
    isSystem: true,
    permissions: [
      'dashboard.view',
      'products.view',
      'inventory.view',
      'inventory.receive',
      'inventory.adjust',
      'inventory.view_movements',
    ],
  },
  viewer: {
    id: 'viewer',
    name: 'Viewer',
    nameAr: 'مستعرض (قراءة فقط)',
    description: 'Read-only access to authorized modules without any creation or mutation capability.',
    descriptionAr: 'صلاحيات قراءة فقط للبيانات المصرح بها بدون أي إمكانية للتعديل أو الإضافة.',
    isSystem: true,
    permissions: ['dashboard.view', 'products.view', 'sales.view', 'customers.view'],
  },
};

export function hasPermission(
  role: OrganizationRole | string | undefined | null,
  permission: PermissionKey
): boolean {
  if (!role) return false;
  const normalizedRole = (role.toLowerCase() as OrganizationRole);
  const def = ROLE_DEFINITIONS[normalizedRole];
  if (!def) return false;
  return def.permissions.includes(permission);
}

export function canManageRole(actorRole: OrganizationRole, targetRole: OrganizationRole): boolean {
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') {
    // Admins cannot change owner or assign owner
    return targetRole !== 'owner';
  }
  return false;
}
