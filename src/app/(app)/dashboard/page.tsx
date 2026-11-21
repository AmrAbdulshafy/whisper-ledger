'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Mic,
  Package,
  Plus,
  Receipt,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Expense, LedgerTransaction, Product, Sale } from '@/lib/data/types';
import { calculateNetCashMovement } from '@/lib/finance/calculations';

type Period = 'today' | 'week' | 'month';

function isWithinPeriod(iso: string, period: Period): boolean {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'today') return date >= startOfToday;
  if (period === 'week') {
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    return date >= startOfWeek;
  }
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  return date >= startOfMonth;
}

export default function DashboardPage() {
  const { t, formatMoney } = useApp();
  const [period, setPeriod] = useState<Period>('today');
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [s, e, p, tx] = await Promise.all([
          repository.listSales(),
          repository.listExpenses(),
          repository.listProducts(),
          repository.listTransactions(),
        ]);
        if (!active) return;
        setSales(s);
        setExpenses(e);
        setProducts(p);
        setTransactions(tx);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const filteredSales = useMemo(
    () => sales.filter((s) => isWithinPeriod(s.saleDate, period)),
    [sales, period]
  );
  const filteredExpenses = useMemo(
    () => expenses.filter((e) => isWithinPeriod(e.expenseDate, period)),
    [expenses, period]
  );

  const totalSales = useMemo(
    () => filteredSales.reduce((acc, s) => acc + s.total, 0),
    [filteredSales]
  );
  const cashCollected = useMemo(
    () => filteredSales.reduce((acc, s) => acc + s.amountPaid, 0),
    [filteredSales]
  );
  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + e.amount, 0),
    [filteredExpenses]
  );
  const netCash = calculateNetCashMovement(cashCollected, totalExpenses);
  const lowStockProducts = useMemo(
    () => products.filter((p) => p.currentStock <= p.minStockThreshold),
    [products]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.title}
        subtitle={t.tagline}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/voice">
              <Button size="md">
                <Mic className="w-4 h-4" />
                {t.dashboard.quickVoiceCta}
              </Button>
            </Link>
            <Link href="/sales/new">
              <Button variant="secondary" size="md">
                <Plus className="w-4 h-4" />
                {t.dashboard.quickSaleCta}
              </Button>
            </Link>
            <Link href="/expenses/new">
              <Button variant="secondary" size="md">
                <Receipt className="w-4 h-4" />
                {t.dashboard.quickExpenseCta}
              </Button>
            </Link>
          </div>
        }
      />

      {/* Period Selector */}
      <div className="inline-flex p-1 rounded-xl bg-surface-elevated border border-border">
        {(['today', 'week', 'month'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
              period === p
                ? 'bg-surface text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {p === 'today'
              ? t.dashboard.periodToday
              : p === 'week'
              ? t.dashboard.periodWeek
              : t.dashboard.periodMonth}
          </button>
        ))}
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 md:p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">{t.dashboard.salesTotal}</span>
            <ShoppingBag className="w-4 h-4 text-accent" />
          </div>
          <p className="text-xl md:text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(totalSales)}
          </p>
        </Card>

        <Card className="p-4 md:p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">{t.dashboard.expensesTotal}</span>
            <Receipt className="w-4 h-4 text-red-400" />
          </div>
          <p className="text-xl md:text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(totalExpenses)}
          </p>
        </Card>

        <Card className="p-4 md:p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">{t.dashboard.netCashMovement}</span>
            <TrendingUp className="w-4 h-4 text-accent" />
          </div>
          <p
            className={`text-xl md:text-2xl font-bold tabular-nums ${
              netCash >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {loading ? '...' : formatMoney(netCash)}
          </p>
        </Card>

        <Card className="p-4 md:p-5 space-y-2">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">{t.dashboard.inventoryCount}</span>
            <Package className="w-4 h-4 text-muted-foreground" />
          </div>
          <p className="text-xl md:text-2xl font-bold tabular-nums">
            {loading ? '...' : products.length}
          </p>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Recent Transactions */}
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base">{t.dashboard.recentTransactions}</h2>
            <Link href="/ledger" className="text-xs text-accent hover:underline">
              {t.nav.ledger}
            </Link>
          </div>

          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-border">
              {transactions.slice(0, 6).map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        tx.direction === 'in'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : tx.direction === 'out'
                          ? 'bg-red-500/15 text-red-400'
                          : 'bg-surface-elevated text-muted-foreground'
                      }`}
                    >
                      {tx.direction === 'in' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : tx.direction === 'out' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <Package className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{tx.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {tx.subtitle || new Date(tx.occurredAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    {tx.amount > 0 && (
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          tx.direction === 'in' ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        {tx.direction === 'in' ? '+' : '-'}
                        {formatMoney(tx.amount)}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(tx.occurredAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Low Stock Alerts */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              {t.dashboard.lowStockAlerts}
            </h2>
            <Link href="/products" className="text-xs text-accent hover:underline">
              {t.nav.products}
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">{t.dashboard.noAlerts}</p>
          ) : (
            <div className="space-y-2.5">
              {lowStockProducts.slice(0, 5).map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.id}`}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-elevated/70 hover:bg-surface-elevated transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.products.minStock}: {p.minStockThreshold}
                    </p>
                  </div>
                  <Badge tone={p.currentStock <= 0 ? 'danger' : 'warning'}>
                    {p.currentStock} {t.products.units[p.unit]}
                  </Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
