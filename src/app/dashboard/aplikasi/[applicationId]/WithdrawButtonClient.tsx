'use client';

import React, { useState, useTransition } from 'react';
import { withdrawApplicationAction } from '@/lib/actions/applications';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { Modal } from '@/components/ui/Modal';

export function WithdrawApplicationButton({
  applicationId,
  disabled,
}: {
  applicationId: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (disabled) return null;

  return (
    <>
      <SecondaryButton size="sm" onClick={() => setOpen(true)}>
        Batalkan Lamaran
      </SecondaryButton>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Batalkan Lamaran?"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm text-neutral-600">
            Apakah Anda yakin ingin menarik/membatalkan lamaran ini? Tindakan ini akan dicatat dalam riwayat status.
          </p>
          {error && <p className="text-xs text-rose-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <SecondaryButton size="sm" onClick={() => setOpen(false)}>
              Kembali
            </SecondaryButton>
            <PrimaryButton
              variant="brand"
              size="sm"
              disabled={isPending}
              onClick={() =>
                startTransition(async () => {
                  const res = await withdrawApplicationAction(applicationId);
                  if (res.error) setError(res.error);
                  else setOpen(false);
                })
              }
            >
              {isPending ? 'Memproses...' : 'Ya, Batalkan'}
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </>
  );
}

