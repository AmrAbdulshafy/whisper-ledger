'use client';

import React from 'react';
import { ResponsiveDialog } from './ResponsiveDialog';
import { Button } from '../ui/primitives';
import { useApp } from '../providers/app-provider';

export interface FormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void | Promise<void>;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  saving?: boolean;
  isDirty?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  disabled?: boolean;
  zIndex?: number;
}

export function FormModal({
  isOpen,
  onClose,
  onSubmit,
  title,
  description,
  children,
  submitLabel,
  cancelLabel,
  saving = false,
  isDirty = false,
  maxWidth = 'lg',
  disabled = false,
  zIndex,
}: FormModalProps) {
  const { t } = useApp();

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onClose={onClose}
      preventClose={saving}
      isDirty={isDirty}
      maxWidth={maxWidth}
      zIndex={zIndex}
      title={title}
      description={description}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={saving}
          >
            {cancelLabel || t.common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={(e) => {
              e.preventDefault();
              onSubmit(e);
            }}
            disabled={saving || disabled}
          >
            {saving ? t.common.saving : submitLabel || t.common.save}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(e);
        }}
        className="space-y-4"
      >
        {children}
      </form>
    </ResponsiveDialog>
  );
}
