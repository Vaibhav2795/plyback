// The review card as markup for next/og (Satori): every element with children is a flex box.
import { PIECE_ART } from '@/lib/chess/pieceArt';
import { CARD_COLOURS as C, CARD_H, CARD_W, cardSquares, countsText, type CardPlayer, type ReviewCardData } from '@/lib/share/reviewCard';

const BOARD = 530;
const SQUARE = BOARD / 8;

function Logo() {
  return (
    <div style={{ display: 'flex', position: 'absolute', right: 50, bottom: 40, fontSize: 34, letterSpacing: -1.5, color: C.ink }}>
      ply<span style={{ color: C.mute }}>back</span>
      <span style={{ color: C.accentTo }}>.</span>
    </div>
  );
}

function Player({ player }: { player: CardPlayer }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
        <span style={{ fontSize: 40, color: C.ink }}>{player.name}</span>
        {player.rating && <span style={{ fontSize: 26, color: C.mute }}>{player.rating}</span>}
        {player.score && <span style={{ marginLeft: 'auto', fontSize: 40, color: C.ink }}>{player.score}</span>}
      </div>
      {player.accuracy != null && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ color: C.ink, fontSize: 30 }}>{player.accuracy.toFixed(1)}</span>
          <span style={{ color: C.mute, fontSize: 20 }}>accuracy</span>
        </div>
      )}
      {player.counts && <div style={{ display: 'flex', fontSize: 21, color: C.mute }}>{countsText(player.counts)}</div>}
    </div>
  );
}

export function ReviewCardImage({ data }: { data: ReviewCardData }) {
  const squares = cardSquares(data.fen, data.flipped);
  return (
    <div style={{ width: CARD_W, height: CARD_H, display: 'flex', background: C.bg, color: C.ink, padding: 50, position: 'relative', fontFamily: 'Geist' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', width: BOARD, height: BOARD, borderRadius: 10, overflow: 'hidden' }}>
        {squares.map((square, i) => (
          <div key={i} style={{ display: 'flex', width: SQUARE, height: SQUARE, background: square.dark ? C.dark : C.light }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws plain <img> only */}
            {square.piece && PIECE_ART[square.piece] && <img src={PIECE_ART[square.piece]} width={SQUARE} height={SQUARE} alt="" />}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 56, paddingTop: 10 }}>
        <div style={{ display: 'flex', fontSize: 22, color: C.mute, textTransform: 'uppercase', letterSpacing: 2 }}>Game review</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, marginTop: 30 }}>
          <Player player={data.top} />
          <div style={{ display: 'flex', height: 1, background: C.line }} />
          <Player player={data.bottom} />
        </div>
        <div style={{ display: 'flex', marginTop: 30, fontSize: 24, color: C.mute }}>{[data.timeControl, data.date].filter(Boolean).join(' · ')}</div>
      </div>
      <Logo />
    </div>
  );
}

/** When the game can't be found: the same frame with the site's promise. */
export function GenericCardImage() {
  return (
    <div
      style={{
        width: CARD_W,
        height: CARD_H,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        background: C.bg,
        color: C.ink,
        padding: 80,
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', fontSize: 72, letterSpacing: -3 }}>Review every game you play.</div>
      <div style={{ display: 'flex', fontSize: 32, color: C.mute, marginTop: 24 }}>Engine-rated moves and plain-English coaching. Free, in your browser.</div>
      <Logo />
    </div>
  );
}
