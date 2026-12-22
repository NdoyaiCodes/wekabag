export type Box = { x: number; y: number; w: number; h: number; r: number };

const steps = 40;
/** A spring with no bounce: it gathers speed, then settles softly. */
export const spring = (t: number) => (1 - (1 + 9 * t) * Math.exp(-9 * t)) / (1 - 10 * Math.exp(-9));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const part = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));

/**
 * Every step of a pop-up travelling between its button (0) and its full size (1).
 * The outline is exactly the button's at 0 and the pop-up's at 1, and the words inside are never squashed.
 */
export function travel(button: Box, full: Box, from: number, to: number) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = mix(from, to, spring(i / steps));
    const w = mix(button.w, full.w, p), h = mix(button.h, full.h, p);
    const scale = Math.max(w / full.w, h / full.h);
    const side = (full.w - w / scale) / 2, under = full.h - h / scale;
    const x = mix(button.x, full.x, p) - full.x - side * scale, y = mix(button.y, full.y, p) - full.y;
    return {
      p,
      box: {
        transform: `translate(${x}px, ${y}px) scale(${scale})`,
        clipPath: `inset(0 ${side}px ${under}px ${side}px round ${mix(button.r, full.r, p) / scale}px)`,
        opacity: part(p, 0, 0.1),
      },
      words: { opacity: part(p, 0.35, 0.85) },
      button: { outlineColor: `color-mix(in srgb, var(--accent) ${p * 100}%, transparent)`, filter: `brightness(${mix(1, 0.8, p)})` },
      shade: { opacity: p },
    };
  });
}
