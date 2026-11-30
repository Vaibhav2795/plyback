'use client';

import dynamic from 'next/dynamic';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

const PasteGameDialog = dynamic(() => import('@/features/paste/PasteGameDialog'), { ssr: false });

const Context = createContext<{ openImport: () => void } | null>(null);
export const useModals = () => useContext(Context) as { openImport: () => void };

export function ModalsProvider({ children }: { children: ReactNode }) {
  const [importing, setImporting] = useState(false);
  const value = useMemo(() => ({ openImport: () => setImporting(true) }), []);
  return (
    <Context.Provider value={value}>
      {children}
      {importing && <PasteGameDialog onClose={() => setImporting(false)} />}
    </Context.Provider>
  );
}
