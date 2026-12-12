export const WHITE = '#FFFFFF';

export type Pixel = { x: number, y: number };

/**
 * Grid cells 0 to width - 1 and 0 to height - 1. Shape utils given bounds
 * only return the pixels inside, without looping over the rest.
 */
export type Bounds = { width: number, height: number };

/**
 * Pixels inside bounds, all of them without bounds.
 */
export function clipPixels(pixels: Pixel[], bounds?: Bounds): Pixel[] {
  if (!bounds) { return pixels; }
  return pixels.filter(({ x, y }) => x >= 0 && x < bounds.width && y >= 0 && y < bounds.height);
}

export type Point = [number, number];

export enum LayerType {
  Pixel = 'pixel',
  Reference = 'reference',
  Pattern = 'pattern',
  Linear = 'linear',
  Radial = 'radial',
}

/**
 * stop 0 to 1
 * colorIndex
 */
export type GradientStop = [number, number];

interface LayerPixel {
  type: LayerType.Pixel;
  path: string;
  color: number;
}

interface LayerReference {
  type: LayerType.Reference;
  id: string;
  position: Point;
}

interface LayerPattern {
  type: LayerType.Pattern;
  id: string;
  path: string;
  offset: Point;
}

interface LayerLinear {
  type: LayerType.Linear;
  start: Point;
  end: Point;
  stops: GradientStop[];
  dither: 'bayer4' | 'bayer8' | 'bayer16';
}

interface LayerRadial {
  type: LayerType.Radial;
  start: Point;
  end: Point;
  stops: GradientStop[];
  transform: [number, number, number, number, number, number];
  dither: 'bayer4' | 'bayer8' | 'bayer16';
}
