import { hsvToRgb, normalizeColor, parseColor, rgbToHex, rgbToHsv } from './utils';

describe('overlayColor utils', () => {

  it('should parse hex, short hex, no # and rgb()', () => {
    expect(parseColor('#4F8FF9')).toEqual({ r: 79, g: 143, b: 249 });
    expect(parseColor('4f8ff9')).toEqual({ r: 79, g: 143, b: 249 });
    expect(parseColor('#F0A')).toEqual({ r: 255, g: 0, b: 170 });
    expect(parseColor('rgb(79, 143, 249)')).toEqual({ r: 79, g: 143, b: 249 });
    expect(parseColor('rgb(79 143 249 / 50%)')).toEqual({ r: 79, g: 143, b: 249 });
    expect(parseColor('rgb(300, 0, 0)')).toEqual({ r: 255, g: 0, b: 0 });
  });

  it('should reject anything else', () => {
    for (const value of ['', '#12', '#12345', '#GGGGGG', 'red', 'rgb(1, 2)', null, undefined]) {
      expect(parseColor(value as any)).toBeNull();
    }
  });

  it('should write uppercase #RRGGBB', () => {
    expect(rgbToHex({ r: 79, g: 143, b: 249 })).toBe('#4F8FF9');
    expect(rgbToHex({ r: 0, g: 5, b: 300 })).toBe('#0005FF');
    expect(normalizeColor('#abc')).toBe('#AABBCC');
    expect(normalizeColor('nope')).toBe('#000000');
    expect(normalizeColor('nope', '#FFFFFF')).toBe('#FFFFFF');
  });

  it('should convert to HSV', () => {
    expect(rgbToHsv({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, v: 1 });
    expect(rgbToHsv({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 1, v: 1 });
    expect(rgbToHsv({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 1, v: 1 });
    expect(rgbToHsv({ r: 0, g: 0, b: 0 })).toEqual({ h: 0, s: 0, v: 0 });
    expect(rgbToHsv({ r: 255, g: 0, b: 255 }).h).toBe(300);
  });

  it('should convert from HSV', () => {
    expect(hsvToRgb({ h: 0, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hsvToRgb({ h: 360, s: 1, v: 1 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hsvToRgb({ h: 60, s: 1, v: 1 })).toEqual({ r: 255, g: 255, b: 0 });
    expect(hsvToRgb({ h: 200, s: 0, v: 0.5 })).toEqual({ r: 128, g: 128, b: 128 });
  });

  it('should round-trip every 8-bit channel value', () => {
    for (let n = 0; n < 256; n += 1) {
      for (const rgb of [{ r: n, g: 255 - n, b: 64 }, { r: 12, g: n, b: n }]) {
        expect(hsvToRgb(rgbToHsv(rgb))).toEqual(rgb);
      }
    }
  });

});
