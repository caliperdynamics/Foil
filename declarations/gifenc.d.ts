// The subset of gifenc's untyped API used by the GIF fallback.
declare module "gifenc" {
  type Palette = number[][];
  const gifenc: {
    quantize(data: Uint8Array, count: number, options: { format: "rgb565" }): Palette;
    applyPalette(data: Uint8Array, palette: Palette, format: "rgb565"): Uint8Array;
    GIFEncoder(): {
      writeFrame(data: Uint8Array, width: number, height: number,
        options: { palette?: Palette; delay: number; repeat?: number }): void;
      finish(): void;
      bytesView(): Uint8Array;
    };
  };
  export default gifenc;
}
