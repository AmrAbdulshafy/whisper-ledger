'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, Card, PageHeader } from '@/components/ui/primitives';
import { useModal } from '@/components/modals/ModalProvider';
import { repository } from '@/lib/data/repository';
import { Expense, Product, Sale } from '@/lib/data/types';
import { calculateNetCashMovement, calculateStockValue } from '@/lib/finance/calculations';
import { generateSalesCsv, generateExpensesCsv, generateProductsCsv, downloadBlob } from '@/lib/data/export';

export default function ReportsPage() {
  const { t, formatMoney, showToast } = useApp();
  const { openDrilldown, openViewSale, openViewExpense, openViewProduct, openAdjustStock } =
    useModal();

  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = () => {
    Promise.all([
      repository.listSales(),
      repository.listExpenses(),
      repository.listProducts(false),
    ])
      .then(([s, e, p]) => {
        setSales(s);
        setExpenses(e);
        setProducts(p);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const metrics = useMemo(() => {
    const activeSales = sales.filter((s) => s.status !== 'voided');
    const activeExpenses = expenses.filter((e) => e.status !== 'voided');

    const salesRevenue = activeSales.reduce((acc, s) => acc + s.total, 0);
    const cashCollected = activeSales.reduce((acc, s) => acc + s.amountPaid, 0);
    const outstandingReceivables = activeSales.reduce((acc, s) => acc + s.remainingBalance, 0);
    const totalExpenses = activeExpenses.reduce((acc, e) => acc + e.amount, 0);
    const netCashMovement = calculateNetCashMovement(cashCollected, totalExpenses);
    const stockValue = calculateStockValue(products);

    const productSalesMap = new Map<string, { name: string; qty: number; revenue: number; product?: Product }>();
    for (const s of activeSales) {
      for (const item of s.items) {
        const key = item.productId || item.productName;
        const prod = products.find((p) => p.id === item.productId);
        const curr = productSalesMap.get(key) || { name: item.productName, qty: 0, revenue: 0, product: prod };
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
      activeSales,
      activeExpenses,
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

  // Drilldown handlers
  const handleRevenueDrilldown = () => {
    openDrilldown({
      title: t.reports.salesRevenue,
      subtitle: `${metrics.activeSales.length} فاتورة بإجمالي ${formatMoney(metrics.salesRevenue)}`,
      items: metrics.activeSales.map((s) => ({
        title: s.customerName || 'عميل نقدي',
        subtitle: `${new Date(s.saleDate).toLocaleDateString('ar-EG')} • المدفوع: ${formatMoney(s.amountPaid)}`,
        amount: s.total,
        badge: s.paymentMethod,
        onClick: () => openViewSale(s),
      })),
    });
  };

  const handleCashCollectedDrilldown = () => {
    openDrilldown({
      title: t.reports.cashCollected,
      subtitle: `المقبوضات النقدية المحصلة: ${formatMoney(metrics.cashCollected)}`,
      items: metrics.activeSales
        .filter((s) => s.amountPaid > 0)
        .map((s) => ({
          title: s.customerName || 'عميل نقدي',
          subtitle: `${new Date(s.saleDate).toLocaleDateString('ar-EG')} (إجمالي الفاتورة: ${formatMoney(s.total)})`,
          amount: s.amountPaid,
          badge: s.paymentMethod,
          onClick: () => openViewSale(s),
        })),
    });
  };

  const handleReceivablesDrilldown = () => {
    const debtors = metrics.activeSales.filter((s) => s.remainingBalance > 0);
    openDrilldown({
      title: t.reports.outstandingReceivables,
      subtitle: `${debtors.length} فواتير آجلة بإجمالي مستحق ${formatMoney(metrics.outstandingReceivables)}`,
      items: debtors.map((s) => ({
        title: s.customerName || 'عميل آجل',
        subtitle: `${new Date(s.saleDate).toLocaleDateString('ar-EG')} (المسدد: ${formatMoney(s.amountPaid)})`,
        amount: s.remainingBalance,
        badge: 'مستحق',
        onClick: () => openViewSale(s),
      })),
    });
  };

  const handleExpensesDrilldown = () => {
    openDrilldown({
      title: t.reports.expensesSummary,
      subtitle: `${metrics.activeExpenses.length} سند صرف بإجمالي ${formatMoney(metrics.totalExpenses)}`,
      items: metrics.activeExpenses.map((e) => ({
        title: e.description || e.category,
        subtitle: `${new Date(e.expenseDate).toLocaleDateString('ar-EG')} • ${e.account || 'الخزنة'}`,
        amount: -e.amount,
        badge: e.category,
        onClick: () => openViewExpense(e),
      })),
    });
  };

  const handleStockValueDrilldown = () => {
    openDrilldown({
      title: t.reports.stockValue,
      subtitle: `قيمة المخزون المقدرة بسعر التكلفة: ${formatMoney(metrics.stockValue)}`,
      items: products.map((p) => ({
        title: p.name,
        subtitle: `الرصيد: ${p.currentStock} ${p.unit} × تكلفة ${formatMoney(p.costPrice)}`,
        amount: p.currentStock * p.costPrice,
        badge: `${p.currentStock} ${p.unit}`,
        onClick: () => openViewProduct(p),
      })),
    });
  };

  const handleExportData = () => {
    try {
      const salesCsv = generateSalesCsv(sales);
      downloadBlob(salesCsv, `whisper-ledger-sales-${new Date().toISOString().split('T')[0]}.csv`);
      const expensesCsv = generateExpensesCsv(expenses);
      downloadBlob(expensesCsv, `whisper-ledger-expenses-${new Date().toISOString().split('T')[0]}.csv`);
      const productsCsv = generateProductsCsv(products);
      downloadBlob(productsCsv, `whisper-ledger-products-${new Date().toISOString().split('T')[0]}.csv`);
      showToast('تم تصدير ملفات البيانات بصيغة CSV بنجاح', 'success');
    } catch {
      showToast('تعذر تصدير البيانات', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.reports.title}
        actions={
          <Button variant="secondary" size="md" onClick={handleExportData}>
            <Download className="w-4 h-4" />
            تصدير تقارير CSV
          </Button>
        }
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <Card
          onClick={handleRevenueDrilldown}
          className="p-5 space-y-1.5 cursor-pointer hover:border-accent/40 transition-all group"
        >
          <p className="text-xs text-muted-foreground group-hover:text-accent">
            {t.reports.salesRevenue}
          </p>
          <p className="text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(metrics.salesRevenue)}
          </p>
          <p className="text-[10px] text-muted-foreground group-hover:text-accent/80">
            اضغط لعرض الفواتير ↗
          </p>
        </Card>

        <Card
          onClick={handleCashCollectedDrilldown}
          className="p-5 space-y-1.5 cursor-pointer hover:border-emerald-400/40 transition-all group"
        >
          <p className="text-xs text-muted-foreground group-hover:text-emerald-400">
            {t.reports.cashCollected}
          </p>
          <p className="text-2xl font-bold text-emerald-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.cashCollected)}
          </p>
          <p className="text-[10px] text-muted-foreground group-hover:text-emerald-400/80">
            اضغط لعرض المتحصلات ↗
          </p>
        </Card>

        <Card
          onClick={handleReceivablesDrilldown}
          className="p-5 space-y-1.5 cursor-pointer hover:border-amber-400/40 transition-all group"
        >
          <p className="text-xs text-muted-foreground group-hover:text-amber-400">
            {t.reports.outstandingReceivables}
          </p>
          <p className="text-2xl font-bold text-amber-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.outstandingReceivables)}
          </p>
          <p className="text-[10px] text-muted-foreground group-hover:text-amber-400/80">
            اضغط لعرض الديون المستحقة ↗
          </p>
        </Card>

        <Card
          onClick={handleExpensesDrilldown}
          className="p-5 space-y-1.5 cursor-pointer hover:border-red-400/40 transition-all group"
        >
          <p className="text-xs text-muted-foreground group-hover:text-red-400">
            {t.reports.expensesSummary}
          </p>
          <p className="text-2xl font-bold text-red-400 tabular-nums">
            {loading ? '...' : formatMoney(metrics.totalExpenses)}
          </p>
          <p className="text-[10px] text-muted-foreground group-hover:text-red-400/80">
            اضغط لعرض المصروفات ↗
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

        <Card
          onClick={handleStockValueDrilldown}
          className="p-5 space-y-1.5 cursor-pointer hover:border-accent/40 transition-all group"
        >
          <p className="text-xs text-muted-foreground group-hover:text-accent">
            {t.reports.stockValue}
          </p>
          <p className="text-2xl font-bold tabular-nums">
            {loading ? '...' : formatMoney(metrics.stockValue)}
          </p>
          <p className="text-[10px] text-muted-foreground group-hover:text-accent/80">
            اضغط لعرض تفاصيل تقييم المخزون ↗
          </p>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Top Selling Products */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">{t.reports.topSelling}</h2>
          {metrics.topSelling.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.common.noData}</p>
          ) : (
            <div className="divide-y divide-border">
              {metrics.topSelling.map((item) => (
                <div
                  key={item.name}
                  onClick={() => item.product && openViewProduct(item.product)}
                  className={`py-2.5 flex items-center justify-between text-sm ${
                    item.product ? 'cursor-pointer hover:bg-surface-elevated/50 px-2 rounded-xl transition-colors' : ''
                  }`}
                >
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

        {/* Low Stock Products */}
        <Card className="p-5 space-y-3">
          <h2 className="font-semibold text-base">{t.reports.lowStockProducts}</h2>
          {metrics.lowStock.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.dashboard.noAlerts}</p>
          ) : (
            <div className="divide-y divide-border">
              {metrics.lowStock.map((p) => (
                <div
                  key={p.id}
                  onClick={() => openAdjustStock(p, () => loadData())}
                  className="py-2.5 flex items-center justify-between text-sm cursor-pointer hover:bg-surface-elevated/50 px-2 rounded-xl transition-colors"
                >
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
