'use client';

import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Badge, Input } from '../ui/primitives';
import { ViewModal } from './ViewModal';
import { useApp } from '../providers/app-provider';

export interface DrillDownItem {
  id?: string;
  title: string;
  subtitle?: string;
  amount?: number;
  direction?: 'in' | 'out' | 'neutral';
  badge?: string;
  badgeTone?: 'success' | 'warning' | 'danger' | 'accent' | 'neutral';
  onClick?: () => void;
}

export interface DrillDownModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  items: DrillDownItem[];
  zIndex?: number;
}

export function DrillDownModal({
  isOpen,
  onClose,
  title,
  subtitle,
  items,
}: DrillDownModalProps) {
  const { formatMoney, t } = useApp();
  const [search, setSearch] = useState('');

  const filtered = items.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return item.title.toLowerCase().includes(q) || (item.subtitle && item.subtitle.toLowerCase().includes(q));
  });

  return (
    <ViewModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle || `${items.length} ${t.common.all}`}
      maxWidth="xl"
    >
      <div className="space-y-3">
        {items.length > 5 && (
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute top-3 start-3.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="ps-10 h-9 text-xs"
            />
          </div>
        )}

        <div className="divide-y divide-border border border-border rounded-2xl overflow-hidden max-h-[60vh] overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="p-4 text-center text-xs text-muted-foreground">لا توجد سجلات مطابقة</p>
          ) : (
            filtered.map((item, idx) => (
              <div
                key={idx}
                onClick={item.onClick}
                className={`p-3.5 flex items-center justify-between gap-3 text-xs bg-surface-elevated/30 transition-colors ${
                  item.onClick ? 'cursor-pointer hover:bg-surface-elevated/70' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground truncate">{item.title}</span>
                    {item.badge && <Badge tone={item.badgeTone || 'neutral'}>{item.badge}</Badge>}
                  </div>
                  {item.subtitle && (
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      {item.subtitle}
                    </p>
                  )}
                </div>
                {item.amount !== undefined && (
                  <span
                    className={`font-bold tabular-nums shrink-0 text-sm ${
                      item.direction === 'in'
                        ? 'text-emerald-400'
                        : item.direction === 'out'
                        ? 'text-red-400'
                        : 'text-foreground'
                    }`}
                  >
                    {item.direction === 'in' ? '+' : item.direction === 'out' ? '-' : ''}
                    {formatMoney(item.amount)}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </ViewModal>
  );
}
