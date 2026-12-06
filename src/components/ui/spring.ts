// A small spring, described the way Apple's design talks do: a damping ratio (1 = settles without
// overshoot, below 1 = a little bounce) and a response (roughly how long it takes, in seconds).
// It starts from wherever the value is now and at whatever speed it's moving, so a motion can be
// grabbed and redirected at any moment without a jump.

export interface SpringOptions {
  from: number;
  to: number;
  /** Starting speed, in units per second (a finger's release speed, for example). */
  velocity?: number;
  /** 1: no overshoot. 0.8: a little bounce, for motion that follows a flick. */
  damping?: number;
  /** Seconds; smaller is snappier. */
  response?: number;
  onUpdate: (value: number, velocity: number) => void;
  onDone?: () => void;
}

/** Runs the spring on animation frames. Returns a function that stops it where it is. */
export function spring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }: SpringOptions): () => void {
  const stiffness = ((2 * Math.PI) / response) ** 2;
  const friction = (4 * Math.PI * damping) / response;
  let x = from;
  let v = velocity;
  let last = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    // Small fixed steps keep it stable even after a long frame.
    let left = Math.min((now - last) / 1000, 0.064);
    last = now;
    while (left > 0) {
      const dt = Math.min(left, 1 / 240);
      v += (-stiffness * (x - to) - friction * v) * dt;
      x += v * dt;
      left -= dt;
    }
    if (Math.abs(x - to) < 0.5 && Math.abs(v) < 10) {
      onUpdate(to, 0);
      onDone?.();
      return;
    }
    onUpdate(x, v);
    frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

/**
 * Where a flick would come to rest, like scrolling slowing down (Apple's projection, with a
 * deceleration rate of 0.998 per millisecond). `velocity` is in units per second.
 */
export const project = (velocity: number, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

/** Past an edge, each extra pixel moves the thing less: it gives, but never runs away. */
export const rubberband = (overshoot: number, size: number, constant = 0.55) => (overshoot * size * constant) / (size + constant * Math.abs(overshoot));

/** Speed over the last ~100ms of pointer samples, in pixels per second. */
export function velocityOf(samples: { y: number; t: number }[]) {
  const end = samples[samples.length - 1];
  const start = samples.find((s) => end.t - s.t <= 100) ?? samples[0];
  const dt = end.t - start.t;
  return dt > 0 ? ((end.y - start.y) / dt) * 1000 : 0;
}
