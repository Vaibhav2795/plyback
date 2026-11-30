'use client';

import type { ReactNode } from 'react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { BottomSheet } from './BottomSheet';
import { Modal } from './Modal';
import { useSheet } from './overlays';

/** A named sheet: a bottom sheet on phones, a centred dialog on larger screens. One open at a time. */
export function Sheet({ name, title, children, className }: { name: string; title: string; children: ReactNode; className?: string }) {
  const { open, hide } = useSheet(name);
  const phone = useMediaQuery('(max-width: 600px)');
  if (phone)
    return (
      <BottomSheet open={open} onClose={hide} title={title}>
        {children}
      </BottomSheet>
    );
  return open ? (
    <Modal title={title} onClose={hide} className={className}>
      {children}
    </Modal>
  ) : null;
}
