/**
 * CSS の unicode-range（"U+3042-3044,U+4e00" の形）を読み書きする。
 * フォントを使う文字だけに減らすとき（scripts/vite-assets.ts）に使う。
 */

/** [はじめ, おわり]（両端を含む）の並び */
export type CodeRange = readonly [number, number];

export function parseUnicodeRange(value: string): CodeRange[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^U\+([0-9a-f?]+)(?:-([0-9a-f]+))?$/i.exec(part);
      if (!m?.[1]) throw new Error(`unicode-range を読めません: ${part}`);
      // "U+4??" のようなワイルドカードは ? を 0〜f に置きかえた範囲
      if (m[1].includes("?")) {
        return [
          parseInt(m[1].replaceAll("?", "0"), 16),
          parseInt(m[1].replaceAll("?", "f"), 16),
        ] as const;
      }
      const start = parseInt(m[1], 16);
      return [start, m[2] ? parseInt(m[2], 16) : start] as const;
    });
}

export function inRanges(code: number, ranges: readonly CodeRange[]): boolean {
  return ranges.some(([a, b]) => code >= a && code <= b);
}

/** 文字コードの集まりを、続いているところはまとめて unicode-range の形にする */
export function formatUnicodeRange(codes: Iterable<number>): string {
  const sorted = [...new Set(codes)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length;) {
    const start = sorted[i] as number;
    let end = start;
    while (sorted[i + 1] === end + 1) {
      end += 1;
      i += 1;
    }
    i += 1;
    const hex = (n: number) => n.toString(16);
    parts.push(
      start === end ? `U+${hex(start)}` : `U+${hex(start)}-${hex(end)}`,
    );
  }
  return parts.join(",");
}
