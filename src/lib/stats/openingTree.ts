// Turns games into a move-by-move opening tree with results from the player's side.
import { Chess } from 'chess.js';
import { namedPlies } from '@/lib/chess/book';
import { pgnMoveTokens } from '@/lib/chess/pgn';
import { TREE_PLIES } from '@/lib/constants';
import type { GameRecord } from '@/types';

export interface TreeNode {
  san: string;
  fen: string;
  ply: number;
  parent: TreeNode | null;
  n: number;
  w: number;
  d: number;
  l: number;
  /** Games through here that were still in a named opening line. */
  book: number;
  children: Map<string, TreeNode>;
  games: GameRecord[];
}

const createNode = (san: string, fen: string, ply: number, parent: TreeNode | null): TreeNode => ({
  san,
  fen,
  ply,
  parent,
  n: 0,
  w: 0,
  d: 0,
  l: 0,
  book: 0,
  children: new Map(),
  games: [],
});

function count(node: TreeNode, game: GameRecord, named: number) {
  node.n++;
  node[game.result === 'W' ? 'w' : game.result === 'D' ? 'd' : 'l']++;
  if (node.ply <= named) node.book++;
  node.games.push(game);
}

/** Builds the tree, yielding to the browser every 25 games. */
export async function buildOpeningTree(games: GameRecord[], plies = TREE_PLIES): Promise<TreeNode> {
  const root = createNode('', new Chess().fen(), 0, null);
  let done = 0;
  for (const game of games) {
    if (game.rules !== 'chess') continue;
    if (done % 25 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    done++;
    const named = namedPlies(game.source);
    const chess = new Chess();
    let node = root;
    count(node, game, named);
    for (const token of pgnMoveTokens(game.source.pgn).slice(0, plies)) {
      const move = chess.move(token, { sloppy: true });
      if (!move) break;
      let child = node.children.get(move.san);
      if (!child) node.children.set(move.san, (child = createNode(move.san, chess.fen(), node.ply + 1, node)));
      node = child;
      count(node, game, named);
    }
  }
  return root;
}

/** Percentage score at a node: a draw counts half. */
export const treeScore = (node: TreeNode) => (node.n ? ((node.w + node.d / 2) / node.n) * 100 : 0);

/** Nodes from the first move down to this one. */
export function pathTo(node: TreeNode): TreeNode[] {
  const path: TreeNode[] = [];
  for (let n: TreeNode | null = node; n?.parent; n = n.parent) path.unshift(n);
  return path;
}

/** The moves to a node, for example "1.e4 c5 2.Nf3". */
export const lineText = (node: TreeNode) =>
  pathTo(node)
    .map((n) => (n.ply % 2 ? `${(n.ply + 1) / 2}.${n.san}` : n.san))
    .join(' ');

/** Lines the player keeps losing: the most specific position for each bad run. */
export function losingLines(root: TreeNode, { minGames = 4, maxScore = 35, limit = 5 } = {}): TreeNode[] {
  const found: TreeNode[] = [];
  const walk = (node: TreeNode): boolean => {
    let deeper = false;
    for (const child of node.children.values()) if (child.n >= minGames && walk(child)) deeper = true;
    const bad = node.ply >= 3 && node.n >= minGames && treeScore(node) <= maxScore;
    // Skip a node when a deeper bad line covers almost all of its games.
    if (bad && !found.some((f) => pathTo(f).includes(node) && f.n >= node.n * 0.8)) {
      found.push(node);
      return true;
    }
    return deeper;
  };
  walk(root);
  const weight = (n: TreeNode) => n.n * (50 - treeScore(n));
  return found.sort((a, b) => weight(b) - weight(a)).slice(0, limit);
}

/** Whether this move is where games stopped following a named line. */
export const leavesBook = (node: TreeNode) => !!node.parent && node.book === 0 && node.parent.book > 0;
