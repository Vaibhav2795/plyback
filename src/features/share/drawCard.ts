// Draws the 1200×630 share image on a canvas.
import { boardFromFen, squaresInView, isDarkSquare } from '@/lib/chess/fen';
import type { VerboseMove } from '@/types';

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

export interface CardData {
  fen: string;
  last: VerboseMove | undefined;
  flipped: boolean;
  headline: string;
  big: string;
  bigLabel: string;
  highlight: string;
  tactic: string;
  footer: string;
  site: string;
}

const pieces = new Map<string, Promise<HTMLImageElement | null>>();

/** The same piece pictures the board uses, read from their CSS variables. */
function pieceImage(code: string) {
  let image = pieces.get(code);
  if (!image) {
    const url = getComputedStyle(document.documentElement)
      .getPropertyValue(`--piece-${code}`)
      .trim()
      .replace(/^url\(["']?/, '')
      .replace(/["']?\)$/, '');
    image = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    pieces.set(code, image);
  }
  return image;
}

async function drawBoard(context: CanvasRenderingContext2D, data: CardData, origin: number, size: number) {
  const square = size / 8;
  const shown = squaresInView(data.flipped);
  const position = (name: string): [number, number] => {
    const i = shown.indexOf(name);
    return [origin + (i % 8) * square, origin + Math.floor(i / 8) * square];
  };
  for (const name of shown) {
    context.fillStyle = isDarkSquare(name) ? '#8ca2ad' : '#dee3e6';
    context.fillRect(...position(name), square + 0.5, square + 0.5);
  }
  if (data.last) {
    context.fillStyle = 'rgba(255,214,64,.55)';
    for (const name of [data.last.from, data.last.to]) context.fillRect(...position(name), square, square);
  }
  for (const [name, piece] of boardFromFen(data.fen)) {
    const image = await pieceImage(piece.color + piece.type.toUpperCase());
    if (image) context.drawImage(image, ...position(name), square, square);
  }
}

/** Writes text, shrinking it until it fits. */
function write(
  context: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  { size, weight = 600, color = '#fafafa', max = 520 }: { size: number; weight?: number; color?: string; max?: number },
) {
  let px = size;
  do {
    context.font = `${weight} ${px}px "Inter Variable", Inter, system-ui, sans-serif`;
    px -= 2;
  } while (context.measureText(value).width > max && px > 14);
  context.fillStyle = color;
  context.fillText(value, x, y);
}

export async function drawCard(canvas: HTMLCanvasElement, data: CardData) {
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  await document.fonts?.ready;
  context.fillStyle = '#09090b';
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  const glow = context.createRadialGradient(1050, 80, 40, 1050, 80, 520);
  glow.addColorStop(0, 'rgba(99,102,241,.35)');
  glow.addColorStop(1, 'rgba(99,102,241,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  await drawBoard(context, data, 40, 550);
  const x = 640;
  write(context, 'plyback.', x, 82, { size: 34, weight: 800 });
  write(context, data.headline, x, 178, { size: 34, color: '#a1a1aa' });
  write(context, data.big, x, 310, { size: 132, weight: 800 });
  write(context, data.bigLabel, x, 354, { size: 30, color: '#a1a1aa' });
  if (data.highlight) write(context, data.highlight, x, 446, { size: 52, weight: 800, color: '#4ade80' });
  if (data.tactic) write(context, data.tactic, x, 488, { size: 28, color: '#a1a1aa' });
  write(context, data.footer, x, 552, { size: 24, color: '#d4d4d8' });
  write(context, data.site, x, 590, { size: 22, color: '#71717a' });
}
