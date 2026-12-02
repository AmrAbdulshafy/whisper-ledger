'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ArrowUpDown, Eye, Package, Pencil, Plus, Search } from 'lucide-react';
import { useApp } from '@/components/providers/app-provider';
import { Badge, Button, EmptyState, Input, PageHeader, Select } from '@/components/ui/primitives';
import { ColumnDef, DataTable, RowAction } from '@/components/tables/DataTable';
import { FormModal } from '@/components/modals/FormModal';
import { ViewModal } from '@/components/modals/ViewModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { repository } from '@/lib/data/repository';
import { Product, ProductUnit } from '@/lib/data/types';

export default function ProductsPage() {
  const { t, formatMoney, hasPermission } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal states
  const [viewProduct, setViewProduct] = useState<Product | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);

  // Form states for Create/Edit
  const [formSku, setFormSku] = useState('');
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formUnit, setFormUnit] = useState<ProductUnit>('piece');
  const [formCostPrice, setFormCostPrice] = useState('0');
  const [formSellingPrice, setFormSellingPrice] = useState('0');
  const [formCurrentStock, setFormCurrentStock] = useState('0');
  const [formMinThreshold, setFormMinThreshold] = useState('5');
  const [formSaving, setFormSaving] = useState(false);

  // Adjustment states
  const [adjustType, setAdjustType] = useState<'addition' | 'reduction' | 'adjustment'>('addition');
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustSaving, setAdjustSaving] = useState(false);

  const loadData = () => {
    setLoading(true);
    repository
      .listProducts(false)
      .then((pList) => {
        setProducts(pList);
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          if (params.get('modal') === 'new') {
            openCreateModal();
          } else if (params.get('view')) {
            const match = pList.find((p) => p.id === params.get('view'));
            if (match) setViewProduct(match);
          }
        }
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    const onUpdate = () => loadData();
    window.addEventListener('wl-data-updated', onUpdate);
    return () => window.removeEventListener('wl-data-updated', onUpdate);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
    );
  }, [products, search]);

  const openCreateModal = () => {
    setFormSku('');
    setFormName('');
    setFormDesc('');
    setFormUnit('piece');
    setFormCostPrice('0');
    setFormSellingPrice('0');
    setFormCurrentStock('0');
    setFormMinThreshold('5');
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setFormSaving(true);
    try {
      await repository.createProduct({
        sku: formSku.trim() || undefined,
        name: formName.trim(),
        description: formDesc.trim() || undefined,
        unit: formUnit,
        costPrice: Number(formCostPrice) || 0,
        sellingPrice: Number(formSellingPrice) || 0,
        currentStock: Number(formCurrentStock) || 0,
        minStockThreshold: Number(formMinThreshold) || 5,
      });
      setCreateModalOpen(false);
      loadData();
    } finally {
      setFormSaving(false);
    }
  };

  const openEditModal = (p: Product) => {
    setEditProduct(p);
    setFormSku(p.sku || '');
    setFormName(p.name);
    setFormDesc(p.description || '');
    setFormUnit(p.unit);
    setFormCostPrice(String(p.costPrice));
    setFormSellingPrice(String(p.sellingPrice));
    setFormMinThreshold(String(p.minStockThreshold));
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProduct || !formName.trim()) return;
    setFormSaving(true);
    try {
      await repository.updateProduct(editProduct.id, {
        sku: formSku.trim() || undefined,
        name: formName.trim(),
        description: formDesc.trim() || undefined,
        unit: formUnit,
        costPrice: Number(formCostPrice) || 0,
        sellingPrice: Number(formSellingPrice) || 0,
        minStockThreshold: Number(formMinThreshold) || 5,
      });
      setEditProduct(null);
      if (viewProduct?.id === editProduct.id) {
        setViewProduct((prev) =>
          prev
            ? {
                ...prev,
                sku: formSku.trim() || null,
                name: formName.trim(),
                description: formDesc.trim() || null,
                unit: formUnit,
                costPrice: Number(formCostPrice) || 0,
                sellingPrice: Number(formSellingPrice) || 0,
                minStockThreshold: Number(formMinThreshold) || 5,
              }
            : null
        );
      }
      loadData();
    } finally {
      setFormSaving(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct || !adjustReason.trim()) return;
    const qty = Number(adjustQty);
    if (!qty || qty <= 0) return;

    setAdjustSaving(true);
    try {
      const delta = adjustType === 'reduction' ? -qty : qty;
      await repository.adjustStock(adjustProduct.id, adjustType, delta, adjustReason.trim());
      setAdjustProduct(null);
      setAdjustReason('');
      setAdjustQty('1');
      loadData();
    } finally {
      setAdjustSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    await repository.archiveProduct(archiveTarget.id);
    setArchiveTarget(null);
    if (viewProduct?.id === archiveTarget.id) setViewProduct(null);
    loadData();
  };

  const columns: ColumnDef<Product>[] = [
    {
      key: 'name',
      header: t.products.name,
      render: (p) => (
        <div>
          <div className="font-semibold text-foreground flex items-center gap-2">
            <span>{p.name}</span>
            {p.sku && (
              <span className="font-mono text-[11px] text-muted-foreground bg-surface-elevated px-1.5 py-0.5 rounded">
                {p.sku}
              </span>
            )}
          </div>
          {p.description && (
            <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{p.description}</p>
          )}
        </div>
      ),
    },
    {
      key: 'sellingPrice',
      header: t.products.sellingPrice,
      render: (p) => <span className="font-bold tabular-nums">{formatMoney(p.sellingPrice)}</span>,
    },
    ...(hasPermission('products.view_cost')
      ? [
          {
            key: 'costPrice',
            header: t.products.costPrice,
            render: (p: Product) => (
              <span className="text-muted-foreground tabular-nums text-xs">
                {formatMoney(p.costPrice)}
              </span>
            ),
          },
        ]
      : []),
    {
      key: 'stock',
      header: t.products.currentStock,
      render: (p) => {
        const tone =
          p.currentStock <= 0 ? 'danger' : p.currentStock <= p.minStockThreshold ? 'warning' : 'success';
        return (
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums">
              {p.currentStock} {t.products.units[p.unit]}
            </span>
            <Badge tone={tone}>
              {p.currentStock <= 0
                ? t.products.outOfStock
                : p.currentStock <= p.minStockThreshold
                ? t.products.lowStock
                : t.products.inStock}
            </Badge>
          </div>
        );
      },
    },
  ];

  const getRowActions = (p: Product): RowAction[] => [
    {
      label: t.common.edit,
      icon: Eye,
      onClick: () => setViewProduct(p),
      tone: 'default',
    },
    ...(hasPermission('products.update')
      ? [
          {
            label: t.common.edit,
            icon: Pencil,
            onClick: () => openEditModal(p),
            tone: 'default' as const,
          },
        ]
      : []),
    ...(hasPermission('inventory.adjust')
      ? [
          {
            label: t.products.adjustStock,
            icon: ArrowUpDown,
            onClick: () => {
              setAdjustProduct(p);
              setAdjustType('addition');
              setAdjustQty('1');
              setAdjustReason('');
            },
            tone: 'accent' as const,
          },
        ]
      : []),
    ...(hasPermission('products.archive')
      ? [
          {
            label: t.products.archiveProduct,
            icon: Archive,
            onClick: () => setArchiveTarget(p),
            tone: 'danger' as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.products.title}
        actions={
          hasPermission('products.create') && (
            <Button onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              {t.products.newProduct}
            </Button>
          )
        }
      />

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-muted-foreground absolute top-3 start-3.5" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.common.search}
          className="ps-10"
        />
      </div>

      <DataTable
        data={filtered}
        keyExtractor={(p) => p.id}
        columns={columns}
        onRowClick={(p) => setViewProduct(p)}
        actions={getRowActions}
        loading={loading}
        emptyState={
          <EmptyState
            icon={Package}
            title={t.products.emptyTitle}
            subtitle={t.products.emptySubtitle}
            action={
              hasPermission('products.create') && (
                <Button onClick={openCreateModal}>{t.products.newProduct}</Button>
              )
            }
          />
        }
      />

      {/* 1. View Product Details Modal */}
      {viewProduct && (
        <ViewModal
          isOpen={Boolean(viewProduct)}
          onClose={() => setViewProduct(null)}
          title={viewProduct.name}
          subtitle={viewProduct.sku ? `SKU: ${viewProduct.sku}` : undefined}
          badge={
            <Badge
              tone={
                viewProduct.currentStock <= 0
                  ? 'danger'
                  : viewProduct.currentStock <= viewProduct.minStockThreshold
                  ? 'warning'
                  : 'success'
              }
            >
              {viewProduct.currentStock <= 0
                ? t.products.outOfStock
                : viewProduct.currentStock <= viewProduct.minStockThreshold
                ? t.products.lowStock
                : t.products.inStock}
            </Badge>
          }
          actions={
            <>
              {hasPermission('products.update') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const p = viewProduct;
                    setViewProduct(null);
                    openEditModal(p);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {t.common.edit}
                </Button>
              )}
              {hasPermission('inventory.adjust') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const p = viewProduct;
                    setViewProduct(null);
                    setAdjustProduct(p);
                  }}
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  {t.products.adjustStock}
                </Button>
              )}
              {hasPermission('products.archive') && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    const p = viewProduct;
                    setArchiveTarget(p);
                  }}
                >
                  <Archive className="w-3.5 h-3.5" />
                  {t.products.archiveProduct}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            {viewProduct.description && (
              <p className="text-sm text-muted-foreground">{viewProduct.description}</p>
            )}

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-surface-elevated">
              <div>
                <p className="text-xs text-muted-foreground">{t.products.sellingPrice}</p>
                <p className="text-base font-bold tabular-nums">
                  {formatMoney(viewProduct.sellingPrice)}
                </p>
              </div>
              {hasPermission('products.view_cost') && (
                <div>
                  <p className="text-xs text-muted-foreground">{t.products.costPrice}</p>
                  <p className="text-base font-bold tabular-nums text-muted-foreground">
                    {formatMoney(viewProduct.costPrice)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">{t.products.currentStock}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {viewProduct.currentStock} {t.products.units[viewProduct.unit]}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{t.products.minStock}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {viewProduct.minStockThreshold} {t.products.units[viewProduct.unit]}
                </p>
              </div>
            </div>

            <div className="text-[11px] text-muted-foreground space-y-1 pt-1 border-t border-border">
              <p>ID: {viewProduct.id}</p>
              <p>{new Date(viewProduct.createdAt).toLocaleString()}</p>
            </div>
          </div>
        </ViewModal>
      )}

      {/* 2. Create Product Modal */}
      <FormModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
        title={t.products.newProduct}
        submitLabel={t.common.save}
        saving={formSaving}
      >
        <div className="grid sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.name} *
            </label>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="مثال: بن برازيلي محمص"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.sku}
            </label>
            <Input
              value={formSku}
              onChange={(e) => setFormSku(e.target.value)}
              placeholder="SKU-001"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.unit}
            </label>
            <Select
              value={formUnit}
              onChange={(e) => setFormUnit(e.target.value as ProductUnit)}
            >
              {Object.entries(t.products.units).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.sellingPrice} *
            </label>
            <Input
              type="number"
              min="0"
              step="any"
              value={formSellingPrice}
              onChange={(e) => setFormSellingPrice(e.target.value)}
              required
            />
          </div>

          {hasPermission('products.view_cost') && (
            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.costPrice}
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={formCostPrice}
                onChange={(e) => setFormCostPrice(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.currentStock}
            </label>
            <Input
              type="number"
              step="any"
              value={formCurrentStock}
              onChange={(e) => setFormCurrentStock(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.minStock}
            </label>
            <Input
              type="number"
              min="0"
              step="any"
              value={formMinThreshold}
              onChange={(e) => setFormMinThreshold(e.target.value)}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1 text-foreground">
              {t.products.description}
            </label>
            <Input
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="وصف اختياري للمنتج..."
            />
          </div>
        </div>
      </FormModal>

      {/* 3. Edit Product Modal */}
      {editProduct && (
        <FormModal
          isOpen={Boolean(editProduct)}
          onClose={() => setEditProduct(null)}
          onSubmit={handleEditSubmit}
          title={t.products.editProduct}
          submitLabel={t.common.save}
          saving={formSaving}
        >
          <div className="grid sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.name} *
              </label>
              <Input
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.sku}
              </label>
              <Input
                value={formSku}
                onChange={(e) => setFormSku(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.unit}
              </label>
              <Select
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value as ProductUnit)}
              >
                {Object.entries(t.products.units).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.sellingPrice} *
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={formSellingPrice}
                onChange={(e) => setFormSellingPrice(e.target.value)}
                required
              />
            </div>

            {hasPermission('products.view_cost') && (
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.products.costPrice}
                </label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={formCostPrice}
                  onChange={(e) => setFormCostPrice(e.target.value)}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.minStock}
              </label>
              <Input
                type="number"
                min="0"
                step="any"
                value={formMinThreshold}
                onChange={(e) => setFormMinThreshold(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1 text-foreground">
                {t.products.description}
              </label>
              <Input
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* 4. Controlled Inventory Adjustment Modal */}
      {adjustProduct && (
        <FormModal
          isOpen={Boolean(adjustProduct)}
          onClose={() => setAdjustProduct(null)}
          onSubmit={handleAdjustSubmit}
          title={`${t.products.adjustStock}: ${adjustProduct.name}`}
          submitLabel={t.common.confirm}
          saving={adjustSaving}
          disabled={!adjustReason.trim() || Number(adjustQty) <= 0}
        >
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-surface-elevated text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t.products.currentStock}:</span>
                <span className="font-semibold tabular-nums">
                  {adjustProduct.currentStock} {t.products.units[adjustProduct.unit]}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.products.adjustmentType}
                </label>
                <Select
                  value={adjustType}
                  onChange={(e) =>
                    setAdjustType(e.target.value as 'addition' | 'reduction' | 'adjustment')
                  }
                >
                  <option value="addition">{t.products.addStock}</option>
                  <option value="reduction">{t.products.reduceStock}</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1 text-foreground">
                  {t.products.quantityChange} *
                </label>
                <Input
                  type="number"
                  min="0.001"
                  step="any"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1 text-foreground">
                سبب تعديل المخزون (مطلوب للرقابة والتدقيق) *
              </label>
              <Input
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="مثال: جرد دوري، بضاعة تالفة، وصول شحنة..."
                required
                autoFocus
              />
            </div>
          </div>
        </FormModal>
      )}

      {/* 5. Archive Confirmation Modal */}
      {archiveTarget && (
        <ConfirmModal
          isOpen={Boolean(archiveTarget)}
          onClose={() => setArchiveTarget(null)}
          onConfirm={handleArchive}
          title={t.products.archiveProduct}
          message={t.products.archiveConfirm}
          confirmLabel={t.common.archive}
          tone="danger"
        />
      )}
    </div>
  );
}
