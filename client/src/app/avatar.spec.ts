import { fitWithin, resizeImageFile } from './avatar';

describe('avatar helpers', () => {
  it('shrinks large images and keeps the aspect ratio', () => {
    expect(fitWithin(1024, 512, 256)).toEqual({ width: 256, height: 128 });
    expect(fitWithin(300, 600, 256)).toEqual({ width: 128, height: 256 });
  });

  it('never enlarges small images', () => {
    expect(fitWithin(100, 50, 256)).toEqual({ width: 100, height: 50 });
  });

  it('rejects files that are not png, jpeg or webp', async () => {
    const svg = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' });
    await expect(resizeImageFile(svg)).rejects.toThrow('PNG, JPEG or WebP');
  });

  it('rejects huge files', async () => {
    const big = new File([new Uint8Array(9 * 1024 * 1024)], 'big.png', { type: 'image/png' });
    await expect(resizeImageFile(big)).rejects.toThrow('too large');
  });
});
