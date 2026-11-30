'use client';

import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { Review } from '@/types';
import { useReview } from '../ReviewProvider';
import { MasterGames } from './MasterGames';
import { YourGames } from './YourGames';

const SOURCES = [
  { value: 'mine', label: 'Your games' },
  { value: 'masters', label: 'Master games' },
] as const;

export function ExplorerPanel({ review }: { review: Review }) {
  const { explorerSource, setExplorerSource, board } = useReview();
  return (
    <>
      <SegmentedControl label="Source" options={SOURCES} value={explorerSource} onChange={setExplorerSource} />
      <div>
        {explorerSource === 'mine' ? <YourGames review={review} /> : <MasterGames fen={review.fens[board.ply]} played={review.moves[board.ply]?.san} />}
      </div>
    </>
  );
}
