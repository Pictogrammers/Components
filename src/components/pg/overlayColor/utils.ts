export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Hue in degrees [0, 360), saturation and value (brightness) in [0, 1]. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB = /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*(?:[,/][^)]*)?\)$/i;

/**
 * Reads `#RGB`, `#RRGGBB` (the `#` is optional) or `rgb(r, g, b)`.
 * Returns null for anything else.
 */
export function parseColor(value: string | null | undefined): Rgb | null {
  const text = `${value ?? ''}`.trim();
  const hex = HEX.exec(text);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3) {
      digits = digits.split('').map((d) => d + d).join('');
    }
    return {
      r: parseInt(digits.slice(0, 2), 16),
      g: parseInt(digits.slice(2, 4), 16),
      b: parseInt(digits.slice(4, 6), 16),
    };
  }
  const rgb = RGB.exec(text);
  if (rgb) {
    return {
      r: clamp(parseInt(rgb[1], 10), 0, 255),
      g: clamp(parseInt(rgb[2], 10), 0, 255),
      b: clamp(parseInt(rgb[3], 10), 0, 255),
    };
  }
  return null;
}

function toHexByte(value: number) {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0').toUpperCase();
}

/** `#RRGGBB`, uppercase. */
export function rgbToHex({ r, g, b }: Rgb) {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

/** Any color `parseColor` reads, as `#RRGGBB`. Unreadable input gives `fallback`. */
export function normalizeColor(value: string | null | undefined, fallback = '#000000') {
  const rgb = parseColor(value);
  return rgb ? rgbToHex(rgb) : fallback;
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === rn) {
      h = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      h = (bn - rn) / delta + 2;
    } else {
      h = (rn - gn) / delta + 4;
    }
    h *= 60;
    if (h < 0) {
      h += 360;
    }
  }
  return {
    h,
    s: max === 0 ? 0 : delta / max,
    v: max,
  };
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let rn = 0, gn = 0, bn = 0;
  if (hue < 60) {
    [rn, gn, bn] = [c, x, 0];
  } else if (hue < 120) {
    [rn, gn, bn] = [x, c, 0];
  } else if (hue < 180) {
    [rn, gn, bn] = [0, c, x];
  } else if (hue < 240) {
    [rn, gn, bn] = [0, x, c];
  } else if (hue < 300) {
    [rn, gn, bn] = [x, 0, c];
  } else {
    [rn, gn, bn] = [c, 0, x];
  }
  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}
