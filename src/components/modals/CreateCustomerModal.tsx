'use client';

import React, { useEffect, useState } from 'react';
import { useApp } from '../providers/app-provider';
import { Input } from '../ui/primitives';
import { FormModal } from './FormModal';
import { repository } from '@/lib/data/repository';
import { Customer } from '@/lib/data/types';

export interface CreateCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (customer: Customer) => void;
  zIndex?: number;
}

export function CreateCustomerModal({
  isOpen,
  onClose,
  onCreated,
  zIndex,
}: CreateCustomerModalProps) {
  const { t, showToast } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setPhone('');
      setEmail('');
      setAddress('');
      setNotes('');
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('يرجى إدخال اسم العميل', 'error');
      return;
    }

    setSaving(true);
    try {
      const created = await repository.createCustomer({
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      showToast(t.common.save, 'success');
      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ العميل', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title="عميل جديد"
      description="إضافة عميل لدفتر حسابات whisper ledger"
      saving={saving}
      submitLabel={t.common.save}
      maxWidth="md"
      zIndex={zIndex}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-foreground mb-1">اسم العميل *</label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: شركة النور أو أحمد محمود..."
            required
            autoFocus
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-foreground mb-1">رقم الهاتف</label>
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground mb-1">البريد الإلكتروني</label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@example.com"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">العنوان</label>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="المدينة / المنطقة..."
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-1">ملاحظات</label>
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="شروط الدفع أو معلومات إضافية..."
          />
        </div>
      </div>
    </FormModal>
  );
}
