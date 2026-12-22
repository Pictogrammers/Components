/**
 * Pattern fills: a tile of color indexes repeated over an area, see
 * `renderPattern()`. Nothing is dithered or blended, the tile's colors are
 * used as they are, 0 (transparent) included.
 */

export type PatternPoint = [number, number];

export type Pattern = {
  // Color indexes, rows of the tile repeated over the area. 0 is
  // transparent. Empty draws nothing.
  tile: number[][];
  // Grid line crossing a tile's top left corner sits on, from 0 to the
  // width and height. Tiles repeat from it in every direction.
  offset: PatternPoint;
  // Where the tile came from, kept for the host, ex: a frame's id.
  source: string;
};

function mod(value: number, size: number) {
  return ((value % size) + size) % size;
}

/**
 * A tile with every row as long as the first, ex: from a file. Cells that
 * are not whole numbers of 0 or more become 0.
 */
export function normalizeTile(value: unknown): number[][] {
  if (!Array.isArray(value) || !Array.isArray(value[0])) { return []; }
  const width = value[0].length;
  if (width === 0) { return []; }
  return value
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) => Array.from({ length: width }, (_, x) => {
      const color = row[x];
      return typeof color === 'number' && Number.isInteger(color) && color >= 0 ? color : 0;
    }));
}

/**
 * Pattern settings with defaults for what is missing or invalid: an empty
 * tile at 0, 0. Points are rounded to grid line crossings.
 */
export function normalizePattern(value: Partial<Pattern> | null | undefined): Pattern {
  const point = (input: unknown): PatternPoint => Array.isArray(input) && input.length >= 2
    && Number.isFinite(input[0]) && Number.isFinite(input[1])
    ? [Math.round(input[0]), Math.round(input[1])]
    : [0, 0];
  return {
    tile: normalizeTile(value?.tile),
    offset: point(value?.offset),
    source: typeof value?.source === 'string' ? value.source : '',
  };
}

/**
 * Color index of each cell: the tile's cell over it, for cells in `area`;
 * 0 for the rest.
 * @param area Rows of 1 (filled) and 0, `height` by `width`
 */
export function renderPattern(pattern: Pattern, area: number[][], width: number, height: number): number[][] {
  const { tile, offset } = pattern;
  const tileHeight = tile.length;
  const tileWidth = tile[0]?.length ?? 0;
  return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
    if (!area[y]?.[x] || tileWidth === 0 || tileHeight === 0) { return 0; }
    return tile[mod(y - offset[1], tileHeight)][mod(x - offset[0], tileWidth)] ?? 0;
  }));
}

/**
 * Where a pattern's offset starts: the top left corner of the cells set in
 * `area`, or null when none are.
 */
export function fitPatternOffset(area: number[][]): PatternPoint | null {
  let left = Infinity;
  let top = Infinity;
  area.forEach((row, y) => row.forEach((value, x) => {
    if (value) {
      left = Math.min(left, x);
      top = Math.min(top, y);
    }
  }));
  return left === Infinity ? null : [left, top];
}

/**
 * A tile with each color index mapped, ex: after a palette color was
 * removed. -1 becomes 0 (transparent).
 */
export function remapTile(tile: number[][], map: (color: number) => number): number[][] {
  return tile.map((row) => row.map((color) => {
    const mapped = map(color);
    return mapped < 0 ? 0 : mapped;
  }));
}
