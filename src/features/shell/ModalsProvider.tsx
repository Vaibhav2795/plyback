'use client';

import dynamic from 'next/dynamic';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { openSheet } from '@/components/ui/overlays';
import { PASTE_SHEET } from '@/features/paste/sheet';

const PasteGameDialog = dynamic(() => import('@/features/paste/PasteGameDialog'), { ssr: false });

const Context = createContext<{ openImport: () => void } | null>(null);
export const useModals = () => useContext(Context) as { openImport: () => void };

export function ModalsProvider({ children }: { children: ReactNode }) {
  // Loaded on first use, then kept mounted so the sheet can slide in and out.
  const [loaded, setLoaded] = useState(false);
  const value = useMemo(
    () => ({
      openImport: () => {
        setLoaded(true);
        openSheet(PASTE_SHEET);
      },
    }),
    [],
  );
  return (
    <Context.Provider value={value}>
      {children}
      {loaded && <PasteGameDialog />}
    </Context.Provider>
  );
}
