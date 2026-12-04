'use client';

// The phone header's Menu and Search sheets.
import { BottomSheet } from '@/components/ui/BottomSheet';
import { useSheet } from '@/components/ui/overlays';
import { ClearSavedReviews } from '@/features/home/clearReviews';
import { SearchForm } from '@/features/home/SearchForm';
import { openInstallSheet, useInstalled } from '@/features/install/installStore';
import { KofiButton } from '@/features/support/KofiButton';
import { useNavigate } from '@/state/navigation';
import { useModals } from './ModalsProvider';
import { AppearanceRow } from './ThemeControls';
import styles from './Header.module.css';

export const MENU_SHEET = 'menu';
export const SEARCH_SHEET = 'search';

export function MenuSheet() {
  const { open, hide } = useSheet(MENU_SHEET);
  const navigate = useNavigate();
  const { openImport } = useModals();
  const installed = useInstalled();
  const go = (path: string) => {
    hide();
    navigate(path);
  };
  return (
    <BottomSheet open={open} onClose={hide} title="Menu" hideTitle>
      <nav className={styles.menu} aria-label="Menu">
        <button
          type="button"
          onClick={() => {
            hide();
            openImport();
          }}
        >
          Paste a game
        </button>
        <button type="button" onClick={() => go('/live')}>
          Live
        </button>
        <button type="button" onClick={() => go('/top-players')}>
          Top players
        </button>
        <button type="button" onClick={() => go('/compare')}>
          Compare
        </button>
        {!installed && (
          <button type="button" onClick={openInstallSheet}>
            Install app
          </button>
        )}
        <AppearanceRow />
        <ClearSavedReviews variant="menu" />
        <KofiButton onClick={hide}>Support</KofiButton>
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
