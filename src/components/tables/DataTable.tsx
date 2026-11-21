'use client';

import React, { useState } from 'react';
import { LucideIcon, MoreHorizontal } from 'lucide-react';
import { Card } from '../ui/primitives';

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  tone?: 'default' | 'danger' | 'warning' | 'accent';
  disabled?: boolean;
}

export interface ColumnDef<T> {
  key: string;
  header: React.ReactNode;
  className?: string;
  render: (item: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  keyExtractor: (item: T) => string;
  columns: ColumnDef<T>[];
  onRowClick?: (item: T) => void;
  actions?: (item: T) => RowAction[];
  loading?: boolean;
  emptyState?: React.ReactNode;
  className?: string;
}

export function DataTable<T>({
  data,
  keyExtractor,
  columns,
  onRowClick,
  actions,
  loading = false,
  emptyState,
  className = '',
}: DataTableProps<T>) {
  const [mobileMenuOpenId, setMobileMenuOpenId] = useState<string | null>(null);

  if (loading) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground animate-pulse">
        <div className="space-y-3">
          <div className="h-5 bg-surface-elevated rounded w-1/3 mx-auto" />
          <div className="h-4 bg-surface-elevated rounded w-1/2 mx-auto" />
        </div>
      </Card>
    );
  }

  if (data.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <Card className={`overflow-hidden border border-border ${className}`}>
      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface-elevated/40 text-xs font-semibold text-muted-foreground">
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 text-start ${col.className || ''}`}>
                  {col.header}
                </th>
              ))}
              {actions && (
                <th className="px-4 py-3 text-end w-36">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm">
            {data.map((item) => {
              const rowKey = keyExtractor(item);
              const rowActions = actions ? actions(item) : [];

              return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick && onRowClick(item)}
                  tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onRowClick(item);
                    }
                  }}
                  className={`group transition-colors ${
                    onRowClick ? 'cursor-pointer hover:bg-surface-elevated/70 focus:bg-surface-elevated/70 focus:outline-none' : ''
                  }`}
                >
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3.5 align-middle ${col.className || ''}`}>
                      {col.render(item)}
                    </td>
                  ))}
                  {actions && (
                    <td
                      className="px-4 py-3.5 text-end align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                        {rowActions.map((act, idx) => {
                          const Icon = act.icon;
                          const toneClasses = {
                            default: 'text-muted-foreground hover:text-foreground hover:bg-surface-higher',
                            danger: 'text-red-400 hover:text-red-300 hover:bg-red-500/15',
                            warning: 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/15',
                            accent: 'text-accent hover:text-accent hover:bg-accent/15',
                          };
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                act.onClick();
                              }}
                              disabled={act.disabled}
                              title={act.label}
                              className={`p-1.5 rounded-lg text-xs font-medium transition-all ${
                                toneClasses[act.tone || 'default']
                              } disabled:opacity-40 disabled:pointer-events-none`}
                            >
                              <Icon className="w-4 h-4" />
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card / List View */}
      <div className="md:hidden divide-y divide-border">
        {data.map((item) => {
          const rowKey = keyExtractor(item);
          const rowActions = actions ? actions(item) : [];
          const isMenuOpen = mobileMenuOpenId === rowKey;

          return (
            <div
              key={rowKey}
              onClick={() => onRowClick && onRowClick(item)}
              className="p-4 active:bg-surface-elevated/50 transition-colors relative"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  {columns.map((col, idx) => (
                    <div
                      key={col.key}
                      className={idx === 0 ? 'font-semibold text-sm' : 'text-xs text-muted-foreground'}
                    >
                      {col.render(item)}
                    </div>
                  ))}
                </div>

                {rowActions.length > 0 && (
                  <div
                    className="relative shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpenId(isMenuOpen ? null : rowKey)}
                      className="p-2 -me-2 -mt-1 rounded-xl text-muted-foreground hover:text-foreground hover:bg-surface-elevated transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                      aria-label="Actions"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>

                    {isMenuOpen && (
                      <div className="absolute end-0 top-10 z-20 w-44 rounded-2xl bg-surface border border-border shadow-2xl p-1.5 space-y-1 animate-in fade-in duration-150">
                        {rowActions.map((act, idx) => {
                          const Icon = act.icon;
                          const toneClasses = {
                            default: 'text-foreground hover:bg-surface-elevated',
                            danger: 'text-red-400 hover:bg-red-500/15',
                            warning: 'text-amber-400 hover:bg-amber-500/15',
                            accent: 'text-accent hover:bg-accent/15',
                          };
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setMobileMenuOpenId(null);
                                act.onClick();
                              }}
                              disabled={act.disabled}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                                toneClasses[act.tone || 'default']
                              } disabled:opacity-40 disabled:pointer-events-none`}
                            >
                              <Icon className="w-4 h-4" />
                              <span>{act.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
