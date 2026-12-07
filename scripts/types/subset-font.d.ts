// subset-font には型がないので、使う分だけ書く
declare module "subset-font" {
  export default function subsetFont(
    font: Buffer | Uint8Array,
    text: string,
    options?: {
      targetFormat?: "sfnt" | "woff" | "woff2" | "truetype";
      keepFeatures?: string[];
      variationAxes?: Record<
        string,
        number | { min: number; max: number; default?: number }
      >;
      noLayoutClosure?: boolean;
    },
  ): Promise<Buffer>;
}
