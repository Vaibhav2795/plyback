'use client';

import { Sheet } from '@/components/ui/Sheet';
import { closeSheet } from '@/components/ui/overlays';
import { PasteGameForm } from './PasteGameForm';
import { PASTE_SHEET } from './sheet';

/** "Replay any game": a bottom sheet on phones, like the menu and search; a centred dialog elsewhere. */
export default function PasteGameDialog() {
  return (
    <Sheet name={PASTE_SHEET} title="Replay any game">
      <PasteGameForm onDone={() => closeSheet(PASTE_SHEET)} />
    </Sheet>
  );
}
