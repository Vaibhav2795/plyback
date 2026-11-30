'use client';

import { Modal } from '@/components/ui/Modal';
import { PasteGameForm } from './PasteGameForm';

export default function PasteGameDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Replay any game" onClose={onClose}>
      <PasteGameForm onDone={onClose} />
    </Modal>
  );
}
