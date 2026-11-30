'use client';

import { openSheet, useSheet } from '@/components/ui/overlays';
import { Sheet } from '@/components/ui/Sheet';
import type { GameRecord } from '@/types';
import { DeepControls } from './DeepControls';

export const DEEP_SHEET = 'deep-review';
let target: { record: GameRecord; positions: number } | null = null;

/** Opens the depth choices for a saved review. Its progress then shows in the saved list. */
export function openDeepSheet(record: GameRecord, positions: number) {
  target = { record, positions };
  openSheet(DEEP_SHEET);
}

export function DeepSheet() {
  const { hide } = useSheet(DEEP_SHEET);
  return (
    <Sheet name={DEEP_SHEET} title="Re-analyse deeper">
      {target && <DeepControls key={target.record.url} record={target.record} positions={target.positions} choose onStarted={hide} onCancel={hide} />}
    </Sheet>
  );
}
