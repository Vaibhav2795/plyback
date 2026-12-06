'use client';

// The desktop "Install app" button, and removing the old offline service worker.
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { useIsClient } from '@/hooks/useStoredState';
import { track } from '@/lib/analytics';
import { isIos } from './environment';
import { markInstalled, useInstalled, useInstallPrompt } from './installStore';

/** An icon button, shown only where this browser can install the app (Chrome, Edge) or explain how (Safari on iOS). */
export function InstallLink({ className }: { className?: string }) {
  const isClient = useIsClient();
  const prompt = useInstallPrompt();
  const installed = useInstalled();
  const [help, setHelp] = useState(false);

  const ios = isClient && isIos();
  if (installed || (!prompt && !ios)) return null;
  const install = async () => {
    if (!prompt) return setHelp(true);
    await prompt.prompt();
    if ((await prompt.userChoice).outcome === 'accepted') {
      track('install');
      markInstalled();
    }
  };
  return (
    <>
      <button type="button" className={className} aria-label="Install app" title="Install app" onClick={install}>
        <Download size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      {help && (
        <Modal title="Install Plyback" onClose={() => setHelp(false)} closeOnEscape={false}>
          <p style={{ margin: 0 }}>
            In Safari, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.
          </p>
        </Modal>
      )}
    </>
  );
}

/**
 * Plyback no longer works offline. Earlier versions installed a service worker and offline caches;
 * this removes them for returning visitors. The manifest stays, so the app can still be installed.
 */
export function ServiceWorkerCleanup() {
  useEffect(() => {
    navigator.serviceWorker
      ?.getRegistrations()
      .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
      .catch(() => {});
    if (typeof caches !== 'undefined')
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('plyback-')).map((k) => caches.delete(k))))
        .catch(() => {});
  }, []);
  return null;
}
