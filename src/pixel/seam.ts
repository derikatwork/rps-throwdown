// The arena's diagonal split, in stage pixels: a 1-pixel staircase from 56% across the
// top to 44% across the bottom, the same line the vector arena used. The two stages are
// clipped to either side of it, so the seam and both stages share one pixel grid.

export const SEAM = Object.freeze({ top: 0.56, bottom: 0.44 });

/** The seam's column on each row of a w×h stage. */
export function seamColumns(w: number, h: number): number[] {
  return Array.from({ length: h }, (_, y) => Math.round(w * (SEAM.top + ((SEAM.bottom - SEAM.top) * (y + 0.5)) / h)));
}

/** Rows grouped into runs that share a column: [column, first row, row count]. */
function steps(cols: readonly number[]): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  cols.forEach((x, y) => {
    const last = out[out.length - 1];
    if (last && last[0] === x) last[2]++;
    else out.push([x, y, 1]);
  });
  return out;
}

export type SeamPaths = Readonly<{
  /** Everything left of the seam (the player's stage). */
  left: string;
  /** Everything from the seam rightward (the opponent's stage). */
  right: string;
  /** The seam itself, a pixel wide. */
  line: string;
  /** The seam widened to three pixels, for the flash on each reveal. */
  flash: string;
}>;

export function seamPaths(w: number, h: number): SeamPaths {
  const runs = steps(seamColumns(w, h));
  const edge = runs.map(([x, y, n]) => `H${x}V${y + n}`).join('');
  const strip = (dx: number, width: number) => runs.map(([x, y, n]) => `M${x + dx} ${y}h${width}v${n}h-${width}z`).join('');
  return Object.freeze({
    left: `M0 0${edge}H0Z`,
    right: `M${w} 0${edge}H${w}Z`,
    line: strip(0, 1),
    flash: strip(-1, 3),
  });
}
