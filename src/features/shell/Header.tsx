'use client';

import { useEffect, useState } from 'react';
import { ClipboardPaste, Menu, Search } from 'lucide-react';
import { SearchForm } from '@/features/home/SearchForm';
import { InstallLink } from '@/features/install/Install';
import { useModals } from '@/features/shell/ModalsProvider';
import { useNavigate } from '@/state/navigation';
import { usePlayerSession } from '@/state/PlayerSession';
import { openSheet } from '@/components/ui/overlays';
import { AppLink } from './AppLink';
import { ThemeButton } from './ThemeControls';
import { MENU_SHEET, SEARCH_SHEET } from './MobileMenus';
import { useScreen } from './useScreen';
import styles from './Header.module.css';

/** Whether the page has scrolled away from the top. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 0);
    update();
    addEventListener('scroll', update, { passive: true });
    return () => removeEventListener('scroll', update);
  }, []);
  return scrolled;
}

export function Header() {
  const scrolled = useScrolled();
  const screen = useScreen();
  const navigate = useNavigate();
  const { clearFailure } = usePlayerSession();
  const { openImport } = useModals();
  // The home page shows the search form in its hero instead.
  const showSearch = screen !== 'home' && screen !== 'loading';
  return (
    <header className={styles.bar} data-scrolled={scrolled || undefined}>
      <div className={styles.inner}>
        <button
          type="button"
          className={styles.brand}
          aria-label="Plyback home"
          onClick={() => {
            clearFailure();
            navigate('/');
          }}
        >
          <span className={styles.logo}>
            ply<b>back</b>
          </span>
        </button>
        <div className={styles.phone}>
          {screen === 'app' && (
            <button type="button" aria-label="Search players" onClick={() => openSheet(SEARCH_SHEET)}>
              <Search size={22} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
          <button type="button" aria-label="Menu" aria-haspopup="dialog" onClick={() => openSheet(MENU_SHEET)}>
            <Menu size={24} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        {/* Places. */}
        <nav className={styles.nav}>
          <AppLink href="/live" aria-current={screen === 'live' ? 'page' : undefined}>
            Live
          </AppLink>
          <AppLink href="/top-players" aria-current={screen === 'tops' ? 'page' : undefined}>
            Top players
          </AppLink>
          <AppLink href="/compare" aria-current={screen === 'compare' ? 'page' : undefined}>
            Compare
          </AppLink>
        </nav>
        {/* Ways to start a review, then the app's own controls, pinned to the right so the links never move between pages. */}
        <div className={styles.end}>
          {showSearch && (
            <div className={styles.search}>
              <SearchForm variant="header" />
            </div>
          )}
          <button type="button" className={styles.paste} aria-label="Paste a game" title="Paste a PGN or game link" onClick={openImport}>
            <ClipboardPaste size={16} strokeWidth={2} aria-hidden="true" />
            <span className={styles.pasteLabel}>Paste a game</span>
          </button>
          <span className={styles.tools}>
            <InstallLink className={styles.iconButton} />
            <ThemeButton />
          </span>
        </div>
      </div>
    </header>
  );
}
