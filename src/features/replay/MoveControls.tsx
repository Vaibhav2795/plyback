'use client';

import styles from './Layout.module.css';

export interface MoveControlsProps {
  playing: boolean;
  onFirst: () => void;
  onPrevious: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
}

export function MoveControls({ playing, onFirst, onPrevious, onTogglePlay, onNext, onLast, onFlip }: MoveControlsProps) {
  const buttons = [
    { label: 'First move', title: 'First move (Home)', glyph: '«', onClick: onFirst },
    { label: 'Previous move', title: 'Previous (←)', glyph: '‹', onClick: onPrevious },
    { label: playing ? 'Pause' : 'Play', title: 'Play (Space)', glyph: playing ? '❚❚' : '▶', onClick: onTogglePlay },
    { label: 'Next move', title: 'Next (→)', glyph: '›', onClick: onNext },
    { label: 'Last move', title: 'Last move (End)', glyph: '»', onClick: onLast },
    { label: 'Flip board', title: 'Flip board (F)', glyph: '⇅', onClick: onFlip },
  ];
  return (
    <div className={styles.controls}>
      {buttons.map((button, index) => (
        <button key={index} type="button" aria-label={button.label} title={button.title} onClick={button.onClick}>
          {button.glyph}
        </button>
      ))}
    </div>
  );
}
