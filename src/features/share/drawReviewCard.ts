// Draws the review card on a canvas, matching the next/og link preview (ReviewCardImage).
import { PIECE_ART } from '@/lib/chess/pieceArt';
import { CARD_COLOURS as C, CARD_H, CARD_W, cardSquares, countsText, type CardPlayer, type ReviewCardData } from '@/lib/share/reviewCard';

const BOARD = 530;
const SQUARE = BOARD / 8;
const PAD = 50;
const FONT = '"Inter Variable", Inter, system-ui, sans-serif';

const images = new Map<string, Promise<HTMLImageElement | null>>();
function pieceImage(code: string) {
  let image = images.get(code);
  if (!image) {
    image = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = PIECE_ART[code];
    });
    images.set(code, image);
  }
  return image;
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, colour: string, weight = 400, align: CanvasTextAlign = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
  return ctx.measureText(value).width;
}

/** Draws a player's lines from `y` (the name's baseline); returns the baseline of the last line. */
function player(ctx: CanvasRenderingContext2D, p: CardPlayer, x: number, y: number, right: number) {
  const name = text(ctx, p.name, x, y, 40, C.ink, 600);
  if (p.rating) text(ctx, p.rating, x + name + 14, y, 26, C.mute);
  if (p.score) text(ctx, p.score, right, y, 40, C.ink, 600, 'right');
  let line = y;
  if (p.accuracy != null) {
    line += 44;
    const value = text(ctx, p.accuracy.toFixed(1), x, line, 30, C.ink, 600);
    text(ctx, 'accuracy', x + value + 8, line, 20, C.mute);
  }
  if (p.counts) {
    line += 34;
    text(ctx, countsText(p.counts), x, line, 21, C.mute);
  }
  return line;
}

/** Draws the card; resolves once the pieces are on it. */
export async function drawReviewCard(canvas: HTMLCanvasElement, data: ReviewCardData) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  await document.fonts?.ready;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // The board, with rounded corners.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PAD, PAD, BOARD, BOARD, 10);
  ctx.clip();
  const squares = cardSquares(data.fen, data.flipped);
  const pieces = await Promise.all(squares.map((s) => (s.piece ? pieceImage(s.piece) : null)));
  squares.forEach((square, i) => {
    const x = PAD + (i % 8) * SQUARE;
    const y = PAD + Math.floor(i / 8) * SQUARE;
    ctx.fillStyle = square.dark ? C.dark : C.light;
    ctx.fillRect(x, y, SQUARE, SQUARE);
    const img = pieces[i];
    if (img) ctx.drawImage(img, x, y, SQUARE, SQUARE);
  });
  ctx.restore();

  // The players and the game.
  const left = PAD + BOARD + 56;
  const right = CARD_W - PAD;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 22px ${FONT}`;
  ctx.fillStyle = C.mute;
  ctx.textAlign = 'left';
  ctx.letterSpacing = '2px';
  ctx.fillText('GAME REVIEW', left, PAD + 30);
  ctx.letterSpacing = '0px';
  const topEnd = player(ctx, data.top, left, PAD + 110, right);
  ctx.fillStyle = C.line;
  ctx.fillRect(left, topEnd + 26, right - left, 1);
  const bottomEnd = player(ctx, data.bottom, left, topEnd + 90, right);
  text(ctx, [data.timeControl, data.date].filter(Boolean).join(' · '), left, bottomEnd + 60, 24, C.mute);

  // The logo, bottom right.
  ctx.font = `800 34px ${FONT}`;
  ctx.letterSpacing = '-1.5px';
  ctx.textAlign = 'left';
  const parts: [string, string][] = [
    ['ply', C.ink],
    ['back', C.mute],
    ['.', C.accentTo],
  ];
  const width = parts.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
  let x = right - width;
  for (const [t, colour] of parts) {
    ctx.fillStyle = colour;
    ctx.fillText(t, x, CARD_H - 40);
    x += ctx.measureText(t).width;
  }
  ctx.letterSpacing = '0px';
}

export const canvasToPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the image.'))), 'image/png'));
