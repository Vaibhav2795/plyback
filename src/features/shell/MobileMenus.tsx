'use client';

// The phone header's Menu and Search sheets.
import { ArrowUpRight, Check, ChevronRight, ClipboardPaste, Download, Heart, Radio, Trash2, Trophy, Users, type LucideIcon } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useSheet } from '@/components/ui/overlays';
import { ClearSavedReviews } from '@/features/home/clearReviews';
import { SearchForm } from '@/features/home/SearchForm';
import { openInstallSheet, useInstalled } from '@/features/install/installStore';
import { KofiButton } from '@/features/support/KofiButton';
import { useNavigate } from '@/state/navigation';
import { useModals } from './ModalsProvider';
import { AppearanceRow } from './ThemeControls';
import { useScreen } from './useScreen';
import styles from './Header.module.css';

export const MENU_SHEET = 'menu';
export const SEARCH_SHEET = 'search';

/** One row: an icon, a label, and a chevron (or a tick on the page you're on). */
function Row({ icon: Icon, label, onClick, current }: { icon: LucideIcon; label: string; onClick: () => void; current?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-current={current ? 'page' : undefined}>
      <span className={styles.rowIcon} aria-hidden="true">
        <Icon size={17} strokeWidth={2} />
      </span>
      <span className={styles.rowLabel}>{label}</span>
      {current ? <Check className={styles.rowEnd} size={18} aria-hidden="true" /> : <ChevronRight className={styles.rowEnd} size={18} aria-hidden="true" />}
    </button>
  );
}

/** Grouped like a settings list: where to go, things to do, settings, and support. */
export function MenuSheet() {
  const { open, hide } = useSheet(MENU_SHEET);
  const navigate = useNavigate();
  const screen = useScreen();
  const { openImport } = useModals();
  const installed = useInstalled();
  const go = (path: string) => {
    hide();
    navigate(path);
  };
  return (
    <BottomSheet open={open} onClose={hide} title="Menu" hideTitle>
      <nav className={styles.menu} aria-label="Menu">
        <div className={styles.group}>
          <Row icon={Radio} label="Live" current={screen === 'live'} onClick={() => go('/live')} />
          <Row icon={Trophy} label="Top players" current={screen === 'tops'} onClick={() => go('/top-players')} />
          <Row icon={Users} label="Compare" current={screen === 'compare'} onClick={() => go('/compare')} />
        </div>
        <div className={styles.group}>
          <Row
            icon={ClipboardPaste}
            label="Paste a game"
            onClick={() => {
              hide();
              openImport();
            }}
          />
          {!installed && <Row icon={Download} label="Install app" onClick={openInstallSheet} />}
        </div>
        <div className={styles.group}>
          <AppearanceRow />
          <ClearSavedReviews
            variant="menu"
            icon={
              <span className={styles.rowIcon} aria-hidden="true">
                <Trash2 size={17} strokeWidth={2} />
              </span>
            }
          />
        </div>
        <div className={styles.group}>
          <KofiButton onClick={hide}>
            <span className={styles.rowIcon} aria-hidden="true">
              <Heart size={17} strokeWidth={2} />
            </span>
            <span className={styles.rowLabel}>Support Plyback</span>
            <ArrowUpRight className={styles.rowEnd} size={18} aria-hidden="true" />
          </KofiButton>
        </div>
      </nav>
    </BottomSheet>
  );
}

export function SearchSheet() {
  const { open, hide } = useSheet(SEARCH_SHEET);
  return (
    <BottomSheet open={open} onClose={hide} title="Analyse a player">
      <SearchForm variant="sheet" onSubmitted={hide} />
    </BottomSheet>
  );
}
