'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Card, PageHeader } from '@/components/ui/primitives';
import { repository } from '@/lib/data/repository';
import { Expense, Product, Sale } from '@/lib/data/types';
import { calculateNetCashMovement, calculateStockValue } from '@/lib/finance/calculations';

export default function ReportsPage() {
  const { t, formatMoney } = useApp();
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([repository.listSales(), repository.listExpenses(), repository.listProducts()])
      .then(([s, e, p]) => {
        setSales(s);
        setExpenses(e);
        setProducts(p);
      })
      .finally(() => setLoading(false));
  }, []);

  const metrics = useMemo(() => {
    const salesRevenue = sales.reduce((acc, s) => acc + s.total, 0);
    const cashCollected = sales.reduce((acc, s) => acc + s.amountPaid, 0);
    const outstandingReceivables = sales.reduce((acc, s) => acc + s.remainingBalance, 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0);
    const netCashMovement = calculateNetCashMovement(cashCollected, totalExpenses);
    const stockValue = calculateStockValue(products);

    const productSalesMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const s of sales) {
      for (const item of s.items) {
        const key = item.productId || item.productName;
        const curr = productSalesMap.get(key) || { name: item.productName, qty: 0, revenue: 0 };
        curr.qty += item.quantity;
        curr.revenue += item.lineTotal;
        productSalesMap.set(key, curr);
      }
    }
    const topSelling = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const lowStock = products.filter((p) => p.currentStock <= p.minStockThreshold);

    return {
      salesRevenue,
      cashCollected,
      outstandingReceivables,
      totalExpenses,
      netCashMovement,
      stockValue,
      topSelling,
      lowStock,
    };
  }, [sales, expenses, products]);

  return (
    <div className="space-y-6">
      <PageHeader title={t.reports.title} />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <Card className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.salesRevenue}</p>
          <p className="text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(metrics.salesRevenue)}
          </p>
        </Card>

        <Card className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.cashCollected}</p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.cashCollected)}
          </p>
        </Card>

        <Card className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.outstandingReceivables}</p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.outstandingReceivables)}
          </p>
        </Card>

        <Card className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.expensesSummary}</p>
          <p className="text-2xl font-bold text-red-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.totalExpenses)}
          </p>
        </Card>

        <Card glass className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.netCashMovement}</p>
          <p
            className={`text-2xl font-bold tabular-nums ${
              metrics.netCashMovement >= 0 ? 'text-accent' : 'text-red-400'
            }`}
          >
            {loading ? '...' : formatMoney(metrics.netCashMovement)}
          </p>
          <p className="text-[11px] text-muted-foreground">{t.reports.netCashNote}</p>
        </Card>

        <Card className="p-5 space-y-1.5">
          <p className="text-xs text-muted-foreground">{t.reports.stockValue}</p>
          <p className="text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(metrics.stockValue)}
          </p>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">{t.reports.topSelling}</h2>
          {metrics.topSelling.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-border">
              {metrics.topSelling.map((item) => (
                <div key={item.name} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.reports.soldQty}: {item.qty}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatMoney(item.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">{t.reports.lowStockProducts}</h2>
          {metrics.lowStock.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.dashboard.noAlerts}</p>
          ) : (
            <div className="divide-y divide-border">
              {metrics.lowStock.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                  <span className="font-medium">{p.name}</span>
                  <Badge tone={p.currentStock <= 0 ? 'danger' : 'warning'}>
                    {p.currentStock} / {p.minStockThreshold}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
