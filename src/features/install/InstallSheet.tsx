'use client';

import { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button, TextButton } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { useSheet } from '@/components/ui/overlays';
import { track } from '@/lib/analytics';
import { INSTALL_SHEET, installPrompt, installVariant, markInstalled, recordDismissal, type InstallVariant } from './installStore';
import styles from './InstallSheet.module.css';

/** The iOS share symbol: a box with an arrow leaving it. */
const ShareSymbol = () => (
  <svg
    className={styles.share}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" />
  </svg>
);

function IosSteps() {
  return (
    <ol className={styles.steps}>
      <li>
        Tap the Share button in Safari&apos;s toolbar <ShareSymbol />
      </li>
      <li>Scroll and choose “Add to Home Screen”.</li>
      <li>Tap “Add”.</li>
    </ol>
  );
}

function CopyLink() {
  const [label, setLabel] = useState('Copy link');
  const box = useRef<HTMLInputElement>(null);
  const copy = async () => {
    track('install-link-copied');
    try {
      await navigator.clipboard.writeText(location.href);
      setLabel('Copied ✓');
    } catch {
      box.current?.select();
      setLabel('Press and hold to copy');
    }
  };
  return (
    <>
      <p className={styles.note}>Open this page in Safari or Chrome to install Plyback.</p>
      <Input
        ref={box}
        readOnly
        value={typeof location === 'undefined' ? '' : location.href}
        aria-label="Link to this page"
        style={{ width: '100%', marginBottom: 10 }}
      />
      <Button variant="primary" className={styles.primary} onClick={copy}>
        {label}
      </Button>
    </>
  );
}

function PromptButton({ onAccepted, onDeclined }: { onAccepted: () => void; onDeclined: () => void }) {
  const install = async () => {
    const prompt = installPrompt();
    if (!prompt) return onDeclined();
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') onAccepted();
    else onDeclined();
  };
  return (
    <Button variant="primary" className={styles.primary} onClick={install}>
      Install app
    </Button>
  );
}

export function InstallSheet() {
  const { open, hide } = useSheet(INSTALL_SHEET);
  // Worked out as the drawer opens, before its first render, so focus lands on the right control.
  const [variant, setVariant] = useState<InstallVariant | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setVariant(installVariant());
  }

  useEffect(() => {
    if (!open || !variant) return;
    track('install-drawer-shown');
    if (variant === 'ios') track('install-ios-instructions-shown');
  }, [open, variant]);

  // Installing from the browser menu also counts.
  useEffect(() => {
    const installed = () => {
      markInstalled();
      hide();
    };
    window.addEventListener('appinstalled', installed);
    return () => window.removeEventListener('appinstalled', installed);
  }, [hide]);

  const dismiss = () => {
    recordDismissal();
    track('install-dismissed');
    hide();
  };
  const accepted = () => {
    track('install-accepted');
    markInstalled();
    hide();
  };

  return (
    <BottomSheet open={open} onClose={dismiss} title="Get the Plyback app" hideTitle>
      <div className={styles.top}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the small app icon */}
        <img className={styles.icon} src="/icons/icon-192.png" alt="" width={56} height={56} />
        <h2>Get the Plyback app</h2>
        <p>Open Plyback from your home screen: full screen, faster, and your reviews stay on your phone.</p>
      </div>
      {variant === 'prompt' && <PromptButton onAccepted={accepted} onDeclined={dismiss} />}
      {variant === 'ios' && <IosSteps />}
      {variant === 'inapp' && <CopyLink />}
      <TextButton className={styles.later} onClick={dismiss}>
        Not now
      </TextButton>
    </BottomSheet>
  );
}
