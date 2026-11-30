'use client';

import { Card } from '@/components/ui/Card';
import { cx } from '@/components/ui/cx';
import { Table, tableStyles as table } from '@/components/ui/Table';
import text from '@/components/ui/text.module.css';
import { WdlBar } from '@/components/ui/WdlBar';
import { leavesBook, treeScore, type TreeNode } from '@/lib/stats/openingTree';
import type { Colour } from '@/types';
import { useMasters, type Masters } from './useMasters';
import styles from './OpeningTree.module.css';

function Theory({ node, masters, mine }: { node: TreeNode; masters: Masters | undefined; mine: boolean }) {
  if (masters?.moves) {
    const games = masters.moves.get(node.san);
    return games != null ? <span className={table.sub}>{games.toLocaleString()} master games</span> : <span className={styles.flag}>Not in master games</span>;
  }
  return leavesBook(node) ? <span className={styles.flag}>{mine ? 'You leave' : 'Opponent leaves'} the named line</span> : null;
}

function MoveRow({ node, colour, masters, onOpen }: { node: TreeNode; colour: Colour; masters: Masters | undefined; onOpen: (node: TreeNode) => void }) {
  // Odd plies are White's moves.
  const mine = (node.ply % 2 === 1) === (colour === 'white');
  const score = treeScore(node);
  return (
    <tr className={table.clickable} onClick={() => onOpen(node)}>
      <td>
        <button type="button" className={table.go} style={{ color: 'inherit', fontSize: 'inherit' }}>
          <b>
            {Math.ceil(node.ply / 2)}
            {node.ply % 2 ? '.' : '…'} {node.san}
          </b>
        </button>
        <Theory node={node} masters={masters} mine={mine} />
        <span className={table.sub}>{mine ? 'your move' : 'opponent'}</span>
      </td>
      <td className={table.number}>{node.n}</td>
      <td className={cx(table.number, table.hideNarrow)}>{node.w}</td>
      <td className={cx(table.number, table.hideNarrow)}>{node.d}</td>
      <td className={cx(table.number, table.hideNarrow)}>{node.l}</td>
      <td className={table.score}>
        <b className={cx(node.n >= 4 && score <= 35 && text.down)}>{score.toFixed(0)}%</b>
        <WdlBar w={node.w} d={node.d} l={node.l} />
      </td>
    </tr>
  );
}

export function NextMoves({ node, colour, onOpen }: { node: TreeNode; colour: Colour; onOpen: (node: TreeNode) => void }) {
  const { token, masters } = useMasters(node.fen);
  const moves = [...node.children.values()].sort((a, b) => b.n - a.n);
  let note = token
    ? 'Theory is checked against the Lichess master database.'
    : '“Leaves the named line” is an estimate from the opening names in your games. Add a free Lichess token in Replay → Openings → Master games to check against master games instead.';
  if (masters?.error) note = masters.error;
  return (
    <Card>
      <h3>{moves.length ? 'Next moves' : 'End of the tree'}</h3>
      {moves.length ? (
        <Table>
          <thead>
            <tr>
              <th>Move</th>
              <th className={table.number}>Games</th>
              <th className={cx(table.number, table.hideNarrow)}>Won</th>
              <th className={cx(table.number, table.hideNarrow)}>Drawn</th>
              <th className={cx(table.number, table.hideNarrow)}>Lost</th>
              <th className={table.score}>Score</th>
            </tr>
          </thead>
          <tbody>
            {moves.map((child) => (
              <MoveRow key={child.san} node={child} colour={colour} masters={masters} onOpen={onOpen} />
            ))}
          </tbody>
        </Table>
      ) : (
        <p className={text.small}>No later moves are recorded here.</p>
      )}
      <p className={styles.note} style={{ marginTop: 10 }}>
        {note}
      </p>
    </Card>
  );
}
