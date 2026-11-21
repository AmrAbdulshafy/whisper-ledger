'use client';

import React from 'react';
import { ResponsiveDialog } from './ResponsiveDialog';
import { Button } from '../ui/primitives';
import { useApp } from '../providers/app-provider';

export interface ViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}

export function ViewModal({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  children,
  actions,
  maxWidth = 'lg',
}: ViewModalProps) {
  const { t } = useApp();

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={onClose}
      maxWidth={maxWidth}
      title={
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="truncate">{title}</span>
          {badge}
        </div>
      }
      description={subtitle}
      footer={
        <div className="w-full flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">{actions}</div>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t.common.back || t.common.cancel}
          </Button>
        </div>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}
