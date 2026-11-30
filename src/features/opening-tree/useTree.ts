'use client';

// Builds the tree for one colour and remembers the position being looked at.
import { useEffect, useState } from 'react';
import { buildOpeningTree, type TreeNode } from '@/lib/stats/openingTree';
import { useSessionCache, useSessionState } from '@/state/sessionMemory';
import type { Colour, GameRecord } from '@/types';

export function useTree(games: GameRecord[]) {
  const [colour, setColour] = useSessionState<Colour>('tree.colour', 'white');
  const [chosen, setNode] = useSessionState<TreeNode | null>('tree.node', null, games);
  const cache = useSessionCache('tree.built', () => new WeakMap<GameRecord[], Partial<Record<Colour, TreeNode>>>());
  const [, setBuilt] = useState(0);
  const root = cache.get(games)?.[colour] ?? null;

  useEffect(() => {
    if (cache.get(games)?.[colour]) return;
    let wanted = true;
    buildOpeningTree(games.filter((g) => g.colour === colour)).then((tree) => {
      cache.set(games, { ...cache.get(games), [colour]: tree });
      if (wanted) setBuilt((n) => n + 1);
    });
    return () => {
      wanted = false;
    };
  }, [games, colour, cache]);

  return {
    colour,
    root,
    node: chosen ?? root,
    setNode,
    setColour: (next: Colour) => {
      setColour(next);
      setNode(null);
    },
  };
}
