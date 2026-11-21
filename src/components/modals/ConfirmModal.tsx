'use client';

import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button, Input } from '../ui/primitives';
import { ResponsiveDialog } from './ResponsiveDialog';
import { useApp } from '../providers/app-provider';

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'accent';
  requireReason?: boolean;
  reasonPlaceholder?: string;
  zIndex?: number;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  requireReason = false,
  reasonPlaceholder,
  zIndex,
}: ConfirmModalProps) {
  const { t, dir } = useApp();
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const handleConfirm = async () => {
    if (requireReason && !reason.trim()) return;
    setLoading(true);
    try {
      await onConfirm(reason.trim() || undefined);
      setReason('');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (loading) return;
    setReason('');
    onClose();
  };

  const iconMap = {
    danger: <AlertCircle className="w-5 h-5 text-red-400" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-400" />,
    accent: <CheckCircle2 className="w-5 h-5 text-accent" />,
  };

  const toneButtonVariant: Record<'danger' | 'warning' | 'accent', 'danger' | 'primary'> = {
    danger: 'danger',
    warning: 'danger',
    accent: 'primary',
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={handleClose}
      preventClose={loading}
      maxWidth="md"
      zIndex={zIndex}
      title={
        <div className="flex items-center gap-2">
          {iconMap[tone]}
          <span>{title}</span>
        </div>
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={handleClose}
            disabled={loading}
          >
            {cancelLabel || t.common.cancel}
          </Button>
          <Button
            type="button"
            variant={toneButtonVariant[tone]}
            onClick={handleConfirm}
            disabled={loading || (requireReason && !reason.trim())}
          >
            {loading ? t.common.saving : confirmLabel || t.common.confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="text-sm text-muted-foreground leading-relaxed">
          {message}
        </div>

        {requireReason && (
          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-medium text-foreground">
              {dir === 'rtl' ? 'سبب الإجراء (مطلوب)' : 'Reason (Required)'}
            </label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder || (dir === 'rtl' ? 'أدخل سبب الإلغاء أو التعديل...' : 'Enter reason...')}
              disabled={loading}
              autoFocus
            />
          </div>
        )}
      </div>
    </ResponsiveDialog>
  );
}
