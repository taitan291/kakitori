/**
 * 英語ノートの4本線（仕様書 13.4）。キャンバスの CSS の背景として描くので、手書きのデータには入らない。
 * 上から 1・2・3・4 本目。3本目（基本線）だけ赤にする。
 */
export const ENGLISH_LINES = [0.2, 0.4, 0.6, 0.8] as const;
export const BASELINE_INDEX = 2;

/** 横長のキャンバスの縦横比（高さ ÷ 幅） */
export const ENGLISH_ASPECT = 0.4;

export function englishGuideBackground(): string {
  const line = (y: number, color: string, px: number) =>
    `linear-gradient(to bottom, transparent calc(${y * 100}% - ${px / 2}px), ${color} calc(${y * 100}% - ${px / 2}px), ${color} calc(${y * 100}% + ${px / 2}px), transparent calc(${y * 100}% + ${px / 2}px))`;
  return ENGLISH_LINES.map((y, i) =>
    i === BASELINE_INDEX ? line(y, "#f87171", 2) : line(y, "#93c5fd", 1.5),
  ).join(", ");
}
