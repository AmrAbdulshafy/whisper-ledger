import { describe, expect, it } from 'vitest';
import { canManageRole, hasPermission } from './permissions';

describe('Enterprise RBAC & Granular Permissions', () => {
  it('grants Owner all permissions', () => {
    expect(hasPermission('owner', 'dashboard.view')).toBe(true);
    expect(hasPermission('owner', 'products.create')).toBe(true);
    expect(hasPermission('owner', 'sales.void')).toBe(true);
    expect(hasPermission('owner', 'expenses.void')).toBe(true);
    expect(hasPermission('owner', 'users.invite')).toBe(true);
    expect(hasPermission('owner', 'users.update_role')).toBe(true);
  });

  it('restricts Cashier from voiding sales or modifying inventory', () => {
    expect(hasPermission('cashier', 'sales.create')).toBe(true);
    expect(hasPermission('cashier', 'sales.view')).toBe(true);
    expect(hasPermission('cashier', 'sales.void')).toBe(false);
    expect(hasPermission('cashier', 'inventory.adjust')).toBe(false);
    expect(hasPermission('cashier', 'expenses.create')).toBe(false);
    expect(hasPermission('cashier', 'users.invite')).toBe(false);
  });

  it('restricts Inventory Clerk from seeing cost prices or financial reports', () => {
    expect(hasPermission('inventory_clerk', 'products.view')).toBe(true);
    expect(hasPermission('inventory_clerk', 'inventory.adjust')).toBe(true);
    expect(hasPermission('inventory_clerk', 'inventory.receive')).toBe(true);
    expect(hasPermission('inventory_clerk', 'products.view_cost')).toBe(false);
    expect(hasPermission('inventory_clerk', 'sales.create')).toBe(false);
    expect(hasPermission('inventory_clerk', 'reports.view')).toBe(false);
  });

  it('allows Accountant to manage expenses and view ledger but not adjust inventory', () => {
    expect(hasPermission('accountant', 'expenses.create')).toBe(true);
    expect(hasPermission('accountant', 'expenses.void')).toBe(true);
    expect(hasPermission('accountant', 'ledger.view')).toBe(true);
    expect(hasPermission('accountant', 'ledger.export')).toBe(true);
    expect(hasPermission('accountant', 'inventory.adjust')).toBe(false);
  });

  it('enforces role management hierarchy (Admins cannot demote or assign Owner)', () => {
    expect(canManageRole('owner', 'admin')).toBe(true);
    expect(canManageRole('owner', 'owner')).toBe(true);
    expect(canManageRole('admin', 'manager')).toBe(true);
    expect(canManageRole('admin', 'cashier')).toBe(true);
    expect(canManageRole('admin', 'owner')).toBe(false); // Admin cannot manage Owner
  });

  it('handles unknown or empty roles safely by denying sensitive permissions', () => {
    expect(hasPermission(null, 'dashboard.view')).toBe(false);
    expect(hasPermission(undefined, 'sales.create')).toBe(false);
    expect(hasPermission('invalid_role' as unknown as string, 'sales.create')).toBe(false);
  });
});
