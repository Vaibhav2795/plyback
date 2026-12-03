'use client';

import { useEffect } from 'react';

/**
 * Keeps the tab's title while the page is shown. Next applies the route's metadata title on its
 * own schedule (it can land after this page's effects), so a later change is put back.
 */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    if (!title) return;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);
}
