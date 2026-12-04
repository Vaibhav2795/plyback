'use client';

import { Menu, Search } from 'lucide-react';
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

export function Header() {
  const screen = useScreen();
  const navigate = useNavigate();
  const { clearFailure } = usePlayerSession();
  const { openImport } = useModals();
  // The home page shows the search form in its hero instead.
  const showSearch = screen !== 'home' && screen !== 'loading';
  return (
    <header className={styles.bar}>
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
        <nav className={styles.nav}>
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault();
              openImport();
            }}
          >
            Paste a game
          </a>
          <AppLink href="/live" aria-current={screen === 'live' ? 'page' : undefined}>
            Live
          </AppLink>
          <AppLink href="/top-players" aria-current={screen === 'tops' ? 'page' : undefined}>
            Top players
          </AppLink>
          <AppLink href="/compare" aria-current={screen === 'compare' ? 'page' : undefined}>
            Compare
          </AppLink>
          <InstallLink />
          <ThemeButton />
        </nav>
        {showSearch && (
          <div className={styles.search}>
            <SearchForm variant="header" />
          </div>
        )}
      </div>
    </header>
  );
}
