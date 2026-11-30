'use client';

// Providers that live as long as the app, so state survives moving between pages.
import type { ReactNode } from 'react';
import { HabitsProvider } from '@/features/habits/HabitsProvider';
import { ServiceWorkerCleanup } from '@/features/install/Install';
import { ReviewProvider } from '@/features/replay/ReviewProvider';
import { GameSessionProvider, useGameState, type GameState } from '@/state/GameSession';
import { PlayerSessionProvider, usePlayerSession } from '@/state/PlayerSession';
import { SessionMemoryProvider } from '@/state/sessionMemory';
import { Header } from './Header';
import { LoadingScreen } from './LoadingScreen';
import { InstallPrompter } from '@/features/install/InstallPrompter';
import { InstallSheet } from '@/features/install/InstallSheet';
import { ModalsProvider } from './ModalsProvider';
import { MenuSheet, SearchSheet } from './MobileMenus';
import { UndoToast } from './UndoToast';
import { DeepSheet } from '@/features/deep/DeepSheet';
import { StorageFullWatcher } from '@/features/home/StorageFullWatcher';
import { ShareReviewSheet } from '@/features/share/ShareReviewSheet';

function Screens({ children }: { children: ReactNode }) {
  const { loading } = usePlayerSession();
  return (
    <>
      <Header />
      {loading && <LoadingScreen loading={loading} />}
      {/* Kept mounted while loading, so a cancelled or failed load returns to it untouched. */}
      <div hidden={!!loading}>{children}</div>
      <MenuSheet />
      <SearchSheet />
      <InstallSheet />
      <InstallPrompter />
      <ShareReviewSheet />
      <DeepSheet />
      <StorageFullWatcher />
      <UndoToast />
    </>
  );
}

function GameAndBelow({ game, children }: { game: GameState; children: ReactNode }) {
  const { player } = usePlayerSession();
  return (
    <GameSessionProvider state={game} player={player}>
      <ReviewProvider>
        <HabitsProvider>
          <ModalsProvider>
            <Screens>{children}</Screens>
          </ModalsProvider>
        </HabitsProvider>
      </ReviewProvider>
    </GameSessionProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const game = useGameState();
  return (
    <SessionMemoryProvider>
      <PlayerSessionProvider onLoaded={game.reset}>
        <GameAndBelow game={game}>{children}</GameAndBelow>
      </PlayerSessionProvider>
      <ServiceWorkerCleanup />
    </SessionMemoryProvider>
  );
}
