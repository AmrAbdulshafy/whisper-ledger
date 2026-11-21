'use client';

import React, { useEffect, useState } from 'react';
import { Database, Download } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, Input, PageHeader, Select } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import {
  downloadBlob,
  generateExpensesCsv,
  generateFullBackupJson,
  generateLedgerCsv,
  generateProductsCsv,
  generateSalesCsv,
} from '@/lib/data/export';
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
    showToast,
  } = useApp();

  const [businessName, setBusinessName] = useState('Whisper Ledger');
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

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

  useEffect(() => {
    repository
      .getSettings()
      .then((s) => {
        setBusinessName(s.organizationName);
        setAllowNegativeStock(s.allowNegativeStock);
        setCurrency(s.currency);
      })
      .catch(() => undefined);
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

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <PageHeader
        title={t.settings.title}
        actions={<Badge tone="accent">{workspaceMode.toUpperCase()}</Badge>}
      />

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

        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? t.common.saving : t.settings.saveSettings}
          </Button>
        </div>
      </form>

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
    </div>
  );
}
