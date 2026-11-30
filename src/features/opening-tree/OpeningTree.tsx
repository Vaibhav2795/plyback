'use client';

import { useMemo, useRef } from 'react';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { MiniBoard } from '@/components/ui/MiniBoard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Spinner } from '@/components/ui/Spinner';
import text from '@/components/ui/text.module.css';
import { WdlBar } from '@/components/ui/WdlBar';
import { PERIODS, TREE_PLIES } from '@/lib/constants';
import { plural } from '@/lib/format';
import { losingLines, pathTo, treeScore, type TreeNode } from '@/lib/stats/openingTree';
import { useGameSession } from '@/state/GameSession';
import { usePlayerSession } from '@/state/PlayerSession';
import type { Colour } from '@/types';
import { LosingLines, PositionGames } from './LineLists';
import { NextMoves } from './NextMoves';
import { useTree } from './useTree';
import styles from './OpeningTree.module.css';

const COLOURS = [
  { value: 'white', label: 'As White' },
  { value: 'black', label: 'As Black' },
] as const;

function Crumbs({ node, root, onOpen }: { node: TreeNode; root: TreeNode; onOpen: (node: TreeNode) => void }) {
  const path = pathTo(node);
  return (
    <div className={styles.crumbs}>
      <button type="button" aria-current={path.length ? undefined : 'step'} onClick={() => onOpen(root)}>
        Start
      </button>
      {path.map((step, i) => (
        <button key={step.ply} type="button" aria-current={i === path.length - 1 ? 'step' : undefined} onClick={() => onOpen(step)}>
          {step.ply % 2 ? `${(step.ply + 1) / 2}. ` : ''}
          {step.san}
        </button>
      ))}
    </div>
  );
}

function Position({ node, colour }: { node: TreeNode; colour: Colour }) {
  return (
    <Card>
      <div className={styles.boardWrap}>
        <MiniBoard fen={node.fen} flipped={colour === 'black'} className={styles.board} />
      </div>
      <p className={text.small} style={{ margin: '10px 0 0' }}>
        {plural(node.n, 'game')} reached this position. Score <b>{treeScore(node).toFixed(0)}%</b>.
      </p>
      <WdlBar w={node.w} d={node.d} l={node.l} />
    </Card>
  );
}

export default function OpeningTree() {
  const { data, period } = usePlayerSession();
  const { openGame } = useGameSession();
  const { colour, setColour, root, node, setNode } = useTree(data.games);
  const lines = useMemo(() => (root ? losingLines(root) : []), [root]);
  const crumbs = useRef<HTMLDivElement>(null);
  if (!root || !node) {
    return (
      <p className={text.small}>
        <Spinner inline={{ size: 12, offset: -2, gap: 4 }} /> Building your opening tree…
      </p>
    );
  }
  const openLine = (target: TreeNode) => {
    setNode(target);
    crumbs.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return (
    <div className={styles.tree}>
      <CardHeader>
        <div className={styles.title}>
          <h2>Opening tree</h2>
          <span className={text.small}>
            {PERIODS[period].label} · first {TREE_PLIES / 2} moves · score is yours
          </span>
        </div>
        <SegmentedControl label="Colour" options={COLOURS} value={colour} onChange={setColour} />
      </CardHeader>
      {root.n ? (
        <>
          <div ref={crumbs}>
            <Crumbs node={node} root={root} onOpen={setNode} />
          </div>
          <div className={styles.grid}>
            <Position node={node} colour={colour} />
            <NextMoves node={node} colour={colour} onOpen={setNode} />
          </div>
          <LosingLines lines={lines} onOpen={openLine} />
          <PositionGames games={node.games} onOpen={(game) => openGame(game, { ply: node.ply })} />
        </>
      ) : (
        <EmptyState title={`No games as ${colour === 'white' ? 'White' : 'Black'} in this period`}>
          <p>Choose a longer period or the other colour.</p>
        </EmptyState>
      )}
    </div>
  );
}
