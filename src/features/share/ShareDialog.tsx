'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { cx } from '@/components/ui/cx';
import { Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import text from '@/components/ui/text.module.css';
import { useIsClient } from '@/hooks/useStoredState';
import { track } from '@/lib/analytics';
import { shareLink } from '@/lib/share/links';
import { SITE_URL } from '@/lib/site';
import type { Review } from '@/types';
import { buildCard, type ShareMode } from './cardData';
import { CARD_HEIGHT, CARD_WIDTH, drawCard } from './drawCard';
import styles from './Share.module.css';

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob as Blob), 'image/png'));

async function nativeShare(canvas: HTMLCanvasElement, message: string, url: string) {
  const file = new File([await toBlob(canvas)], 'plyback-game.png', { type: 'image/png' });
  const data: ShareData = { title: 'Plyback', text: message, url };
  if (navigator.canShare?.({ files: [file] })) data.files = [file];
  try {
    await navigator.share(data);
  } catch {
    // The visitor closed the share sheet.
  }
}

async function download(canvas: HTMLCanvasElement) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await toBlob(canvas));
  link.download = 'plyback-game.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function SocialLinks({ link, message }: { link: string; message: string }) {
  const q = encodeURIComponent;
  const targets = [
    ['WhatsApp', `https://wa.me/?text=${q(`${message} ${link}`)}`],
    ['Reddit', `https://www.reddit.com/submit?url=${q(link)}&title=${q(message)}`],
    ['X', `https://x.com/intent/post?text=${q(message)}&url=${q(link)}`],
  ];
  return (
    <div className={cx(text.row, text.small, styles.targets)}>
      Post the link on{' '}
      {targets.map(([name, href]) => (
        <a key={name} href={href} target="_blank" rel="noopener">
          {name}
        </a>
      ))}
    </div>
  );
}

interface Props {
  review: Review;
  mode: ShareMode;
  ply: number;
  onClose: () => void;
}

export default function ShareDialog({ review, mode, ply, onClose }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const linkBox = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const isClient = useIsClient();
  // Fixed when the dialog opens.
  const [shared] = useState(() => {
    const built = buildCard(review, mode, ply, location.host);
    return { ...built, link: shareLink(review.record, built.ply, SITE_URL) };
  });

  useEffect(() => {
    track('share-open');
    if (canvas.current) drawCard(canvas.current, shared.card);
  }, [shared]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shared.link);
      setStatus('Link copied.');
    } catch {
      linkBox.current?.select();
      setStatus('Press Ctrl+C or ⌘C to copy.');
    }
  };

  return (
    <Modal title="Share" onClose={onClose} className={styles.dialog}>
      <canvas ref={canvas} className={styles.canvas} width={CARD_WIDTH} height={CARD_HEIGHT} aria-label="Preview of the share image" />
      <Input ref={linkBox} className={styles.link} readOnly value={shared.link} aria-label="Link to this move" />
      <div className={text.row}>
        {isClient && 'share' in navigator && (
          <Button variant="primary" onClick={() => canvas.current && nativeShare(canvas.current, shared.message, shared.link)}>
            Share…
          </Button>
        )}
        <Button onClick={() => canvas.current && download(canvas.current)}>Download image</Button>
        <Button onClick={copy}>Copy link</Button>
      </div>
      <SocialLinks link={shared.link} message={shared.message} />
      <p className={text.small} role="status">
        {status}
      </p>
    </Modal>
  );
}
