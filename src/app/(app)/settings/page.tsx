'use client';

import React, { useEffect, useState } from 'react';
import { Check, Database, Download, Key, Shield, UserPlus, Users } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { FormModal } from '@/components/modals/FormModal';
import { ViewModal } from '@/components/modals/ViewModal';
import { repository } from '@/lib/data/repository';
import {
  downloadBlob,
  generateExpensesCsv,
  generateFullBackupJson,
  generateLedgerCsv,
  generateProductsCsv,
  generateSalesCsv,
} from '@/lib/data/export';
import { ROLE_DEFINITIONS, canManageRole } from '@/lib/rbac/permissions';
import { OrganizationMember, OrganizationRole } from '@/lib/rbac/types';
import { Language, ThemeMode, VoiceLocale } from '@/lib/i18n';

export default function SettingsPage() {
  const {
    t,
    language,
    setLanguage,
    theme,
    setTheme,
    voiceLocale,
    setVoiceLocale,
    currency,
    setCurrency,
    workspaceMode,
    currentUserRole,
    setCurrentUserRole,
    hasPermission,
    showToast,
  } = useApp();

  const [businessName, setBusinessName] = useState('Whisper Ledger');
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  // RBAC & Members state
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrganizationRole>('cashier');
  const [inviteSaving, setInviteSaving] = useState(false);

  const [editRoleMember, setEditRoleMember] = useState<OrganizationMember | null>(null);
  const [newSelectedRole, setNewSelectedRole] = useState<OrganizationRole>('cashier');
  const [roleSaving, setRoleSaving] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<OrganizationMember | null>(null);
  const [matrixModalOpen, setMatrixModalOpen] = useState(false);

  const loadMembers = () => {
    setMembersLoading(true);
    repository
      .listMembers()
      .then(setMembers)
      .finally(() => setMembersLoading(false));
  };

  useEffect(() => {
    repository
      .getSettings()
      .then((s) => {
        setBusinessName(s.organizationName);
        setAllowNegativeStock(s.allowNegativeStock);
        setCurrency(s.currency);
      })
      .catch(() => undefined);

    loadMembers();
  }, [setCurrency]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await repository.updateSettings({
        organizationName: businessName,
        currency,
        allowNegativeStock,
        voiceLocale,
        language,
        theme,
      });
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviteSaving(true);
    try {
      await repository.inviteMember(inviteEmail.trim(), inviteRole);
      setInviteModalOpen(false);
      setInviteEmail('');
      showToast('تم إرسال دعوة الانضمام', 'success');
      loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setInviteSaving(false);
    }
  };

  const handleEditRoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoleMember) return;
    setRoleSaving(true);
    try {
      await repository.updateMemberRole(editRoleMember.id, newSelectedRole);
      setEditRoleMember(null);
      showToast('تم تحديث دور العضو وصلاحياته', 'success');
      loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setRoleSaving(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    try {
      await repository.removeMember(removeTarget.id);
      setRemoveTarget(null);
      showToast('تم حذف العضو من المنشأة', 'success');
      loadMembers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleExportProducts = async () => {
    try {
      setExporting('products');
      const products = await repository.listProducts(true);
      const csv = generateProductsCsv(products);
      downloadBlob(csv, `whisper-ledger-products-${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportSales = async () => {
    try {
      setExporting('sales');
      const sales = await repository.listSales();
      const csv = generateSalesCsv(sales);
      downloadBlob(csv, `whisper-ledger-sales-${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportExpenses = async () => {
    try {
      setExporting('expenses');
      const expenses = await repository.listExpenses();
      const csv = generateExpensesCsv(expenses);
      downloadBlob(csv, `whisper-ledger-expenses-${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleExportLedger = async () => {
    try {
      setExporting('ledger');
      const transactions = await repository.listTransactions();
      const csv = generateLedgerCsv(transactions);
      downloadBlob(csv, `whisper-ledger-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      setExporting(null);
    }
  };

  const handleFullBackup = async () => {
    try {
      setExporting('backup');
      const [settings, products, sales, expenses, movements, transactions] = await Promise.all([
        repository.getSettings(),
        repository.listProducts(true),
        repository.listSales(),
        repository.listExpenses(),
        repository.listMovements(),
        repository.listTransactions(),
      ]);
      const json = generateFullBackupJson({
        settings,
        products,
        sales,
        expenses,
        movements,
        transactions,
      });
      downloadBlob(
        json,
        `whisper-ledger-backup-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json;charset=utf-8;'
      );
      showToast(t.settings.saved, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed', 'error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title={t.settings.title}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="accent">{workspaceMode.toUpperCase()}</Badge>
            <Badge tone="neutral">
              <Shield className="w-3 h-3 inline me-1" />
              {ROLE_DEFINITIONS[currentUserRole]?.nameAr || currentUserRole}
            </Badge>
          </div>
        }
      />

      {/* 1. Team & RBAC Management Card */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <Users className="w-4 h-4 text-accent" />
              <span>{t.rbac.membersTitle}</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">{t.rbac.membersSubtitle}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMatrixModalOpen(true)}
            >
              <Key className="w-3.5 h-3.5" />
              <span>{t.rbac.rolesMatrix}</span>
            </Button>
            {hasPermission('users.invite') && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setInviteEmail('');
                  setInviteRole('cashier');
                  setInviteModalOpen(true);
                }}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t.rbac.inviteMember}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Role Simulator for instant testing */}
        <div className="p-3.5 rounded-2xl bg-surface-elevated/70 border border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-accent" />
              <span>{t.rbac.switchRoleTest}</span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              اختبر واجهة التطبيق وصلاحيات الأزرار فورياً بأي دور وظيفي.
            </p>
          </div>
          <Select
            value={currentUserRole}
            onChange={(e) => setCurrentUserRole(e.target.value as OrganizationRole)}
            className="w-full sm:w-48 text-xs font-medium"
          >
            {Object.entries(ROLE_DEFINITIONS).map(([rKey, def]) => (
              <option key={rKey} value={rKey}>
                {def.nameAr} ({def.name})
              </option>
            ))}
          </Select>
        </div>

        {/* Members List */}
        <div className="divide-y divide-border border border-border rounded-2xl overflow-hidden">
          {membersLoading ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              {t.common.loading}
            </div>
          ) : members.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              لا يوجد أعضاء مسجلون
            </div>
          ) : (
            members.map((mem) => {
              const roleDef = ROLE_DEFINITIONS[mem.role] || {
                name: mem.role,
                nameAr: mem.role,
              };
              const isOwner = mem.role === 'owner';
              const canEditThisMember = canManageRole(currentUserRole, mem.role);

              return (
                <div
                  key={mem.id}
                  className="p-3.5 flex items-center justify-between gap-3 text-xs bg-surface-elevated/30"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground">
                        {mem.fullName || mem.userEmail.split('@')[0]}
                      </span>
                      <Badge tone={isOwner ? 'accent' : 'neutral'}>{roleDef.nameAr}</Badge>
                      <Badge tone={mem.status === 'active' ? 'success' : 'warning'}>
                        {mem.status === 'active'
                          ? t.rbac.active
                          : mem.status === 'invited'
                          ? t.rbac.invited
                          : t.rbac.suspended}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      {mem.userEmail}
                    </p>
                  </div>

                  {hasPermission('users.update_role') && canEditThisMember && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditRoleMember(mem);
                          setNewSelectedRole(mem.role);
                        }}
                      >
                        {t.rbac.editRole}
                      </Button>
                      {!isOwner && hasPermission('users.remove') && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => setRemoveTarget(mem)}
                        >
                          {t.common.delete}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* 2. Business & Localization Settings Form */}
      <form onSubmit={handleSave} className="space-y-4">
        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-sm text-muted-foreground">
            {t.settings.languageSection}
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.settings.uiLanguage}
              </label>
              <Select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.settings.voiceLocale}
              </label>
              <Select
                value={voiceLocale}
                onChange={(e) => setVoiceLocale(e.target.value as VoiceLocale)}
              >
                <option value="ar-EG">🇪🇬 مصري (ar-EG)</option>
                <option value="ar-SA">🇸🇦 خليجي (ar-SA)</option>
                <option value="en-US">🇺🇸 English (en-US)</option>
              </Select>
            </div>
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-sm text-muted-foreground">
            {t.settings.themeSection}
          </h2>
          <div className="grid grid-cols-3 gap-2.5">
            {(['dark', 'light', 'system'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`p-3 rounded-xl border text-xs font-medium transition-all ${
                  theme === mode
                    ? 'bg-accent/15 border-accent text-accent'
                    : 'bg-surface-elevated border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {mode === 'dark'
                  ? t.settings.themeDark
                  : mode === 'light'
                  ? t.settings.themeLight
                  : t.settings.themeSystem}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-semibold text-sm text-muted-foreground">
            {t.settings.businessSection}
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.settings.businessName}
              </label>
              <Input
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                {t.settings.currency}
              </label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                <option value="EGP">EGP (ج.م)</option>
                <option value="SAR">SAR (ر.س)</option>
                <option value="USD">USD ($)</option>
              </Select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={allowNegativeStock}
              onChange={(e) => setAllowNegativeStock(e.target.checked)}
              className="w-4 h-4 accent-emerald-500 rounded"
            />
            <span>{t.settings.allowNegativeStock}</span>
          </label>
        </Card>

        {hasPermission('settings.update') && (
          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? t.common.saving : t.settings.saveSettings}
            </Button>
          </div>
        )}
      </form>

      {/* 3. Data Export & Backups Card */}
      <Card className="p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-sm text-muted-foreground">
            {t.settings.exportSection}
          </h2>
          <p className="text-xs text-muted-foreground/80 mt-1">
            {t.settings.exportSubtitle}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="secondary"
            onClick={handleExportProducts}
            disabled={exporting !== null}
            className="flex items-center justify-center gap-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting === 'products' ? t.common.loading : t.settings.exportProducts}</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleExportSales}
            disabled={exporting !== null}
            className="flex items-center justify-center gap-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting === 'sales' ? t.common.loading : t.settings.exportSales}</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleExportExpenses}
            disabled={exporting !== null}
            className="flex items-center justify-center gap-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting === 'expenses' ? t.common.loading : t.settings.exportExpenses}</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={handleExportLedger}
            disabled={exporting !== null}
            className="flex items-center justify-center gap-2 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting === 'ledger' ? t.common.loading : t.settings.exportLedger}</span>
          </Button>
        </div>

        <div className="pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="primary"
            onClick={handleFullBackup}
            disabled={exporting !== null}
            className="w-full flex items-center justify-center gap-2 text-xs"
          >
            <Database className="w-4 h-4" />
            <span>{exporting === 'backup' ? t.common.loading : t.settings.exportBackup}</span>
          </Button>
        </div>
      </Card>

      {/* Invite Member Modal */}
      <FormModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onSubmit={handleInviteSubmit}
        title={t.rbac.inviteMember}
        submitLabel={t.common.confirm}
        saving={inviteSaving}
      >
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.rbac.email} *
            </label>
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="user@example.com"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.rbac.role}
            </label>
            <Select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as OrganizationRole)}
            >
              {Object.entries(ROLE_DEFINITIONS)
                .filter(([rKey]) => rKey !== 'owner') // Cannot invite directly as owner
                .map(([rKey, def]) => (
                  <option key={rKey} value={rKey}>
                    {def.nameAr} ({def.name})
                  </option>
                ))}
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">
              {ROLE_DEFINITIONS[inviteRole]?.descriptionAr}
            </p>
          </div>
        </div>
      </FormModal>

      {/* Edit Role Modal */}
      {editRoleMember && (
        <FormModal
          isOpen={Boolean(editRoleMember)}
          onClose={() => setEditRoleMember(null)}
          onSubmit={handleEditRoleSubmit}
          title={t.rbac.editRole}
          description={`تعديل دور: ${editRoleMember.fullName || editRoleMember.userEmail}`}
          submitLabel={t.common.save}
          saving={roleSaving}
        >
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.rbac.role}
              </label>
              <Select
                value={newSelectedRole}
                onChange={(e) => setNewSelectedRole(e.target.value as OrganizationRole)}
              >
                {Object.entries(ROLE_DEFINITIONS).map(([rKey, def]) => (
                  <option key={rKey} value={rKey}>
                    {def.nameAr} ({def.name})
                  </option>
                ))}
              </Select>
              <p className="text-[11px] text-muted-foreground mt-1">
                {ROLE_DEFINITIONS[newSelectedRole]?.descriptionAr}
              </p>
            </div>
          </div>
        </FormModal>
      )}

      {/* Remove Member Confirmation */}
      {removeTarget && (
        <ConfirmModal
          isOpen={Boolean(removeTarget)}
          onClose={() => setRemoveTarget(null)}
          onConfirm={handleRemoveMember}
          title={t.rbac.removeMember}
          message={`هل أنت متأكد من إزالة ${removeTarget.fullName || removeTarget.userEmail} من المنشأة؟ سيفقد حق الوصول فوراً.`}
          confirmLabel={t.common.delete}
          tone="danger"
        />
      )}

      {/* Permission Matrix Inspection Modal */}
      <ViewModal
        isOpen={matrixModalOpen}
        onClose={() => setMatrixModalOpen(false)}
        title={t.rbac.rolesMatrix}
        subtitle="صلاحيات الأدوار الوظيفية في نظام Whisper Ledger"
        maxWidth="2xl"
      >
        <div className="space-y-4">
          <div className="grid gap-3">
            {Object.entries(ROLE_DEFINITIONS).map(([rKey, def]) => (
              <div
                key={rKey}
                className="p-3.5 rounded-2xl bg-surface-elevated/70 border border-border/80 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-foreground">{def.nameAr}</span>
                    <span className="font-mono text-muted-foreground text-[11px]">
                      ({def.name})
                    </span>
                  </div>
                  <Badge tone={rKey === 'owner' ? 'accent' : 'neutral'}>
                    {def.permissions.length} صلاحية
                  </Badge>
                </div>
                <p className="text-muted-foreground text-[11px]">{def.descriptionAr}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {def.permissions.slice(0, 10).map((perm) => (
                    <span
                      key={perm}
                      className="px-2 py-0.5 rounded-md bg-surface border border-border font-mono text-[10px] text-foreground/80 flex items-center gap-1"
                    >
                      <Check className="w-2.5 h-2.5 text-accent" />
                      {perm}
                    </span>
                  ))}
                  {def.permissions.length > 10 && (
                    <span className="px-2 py-0.5 rounded-md bg-surface font-mono text-[10px] text-muted-foreground">
                      +{def.permissions.length - 10} المزيد...
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </ViewModal>
    </div>
  );
}
