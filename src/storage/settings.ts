import { sanitizeRange } from "../domain/kanji/range";
import type { RangeSpec } from "../domain/types";
import { PEN_WIDTHS, type PenWidth } from "../handwriting/strokes";
import { readLocalObject, writeLocalJson } from "./local";

/**
 * 端末ごとの設定（localStorage の kanji-study:settings）。JSONの書き出しには含めない（仕様書 7.3）。
 * ペンの設定は漢字・英単語で共通。出題範囲などは漢字の前回の選択（英単語の分は state/vocab/settings）
 */
export interface Settings {
  penWidth: PenWidth;
  penOnly: boolean;
  /** 出題で、最後に間違えた問題を優先する */
  prioritizeWrong: boolean;
  /** 出題で、まだ解いていない問題を優先する */
  prioritizeUnanswered: boolean;
  /** 最後に使った出題範囲（仕様書 9.4） */
  lastRange: RangeSpec | null;
  /** lastRange を保存したときに問題データにあった回。増えた回の扱いに使う */
  lastKnownRounds: number[] | null;
  /** 最後に選んだ問題数。0 は「すべて」 */
  lastCount: number;
  /** 書いて答える回（漢字の出題・英単語のテスト（書く））を、1問ずつその場で採点する */
  gradeEach: boolean;
}

const KEY = "kanji-study:settings";

export const DEFAULT_SETTINGS: Settings = {
  penWidth: "normal",
  penOnly: false,
  prioritizeWrong: false,
  prioritizeUnanswered: false,
  lastRange: null,
  lastKnownRounds: null,
  lastCount: 10,
  gradeEach: false,
};

/** 読めない・壊れているときは初期値に戻す */
export function loadSettings(
  storage: Storage | undefined = globalThis.localStorage,
): Settings {
  const v = readLocalObject(KEY, storage);
  if (!v) return { ...DEFAULT_SETTINGS };
  // 以前の設定（両方まとめた prioritize）は、両方の初期値として引き継ぐ
  const legacy = typeof v.prioritize === "boolean" ? v.prioritize : undefined;
  const flag = (value: unknown, fallback: boolean) =>
    typeof value === "boolean" ? value : (legacy ?? fallback);
  return {
    penWidth:
      typeof v.penWidth === "string" && v.penWidth in PEN_WIDTHS
        ? (v.penWidth as PenWidth)
        : DEFAULT_SETTINGS.penWidth,
    penOnly:
      typeof v.penOnly === "boolean" ? v.penOnly : DEFAULT_SETTINGS.penOnly,
    prioritizeWrong: flag(v.prioritizeWrong, DEFAULT_SETTINGS.prioritizeWrong),
    prioritizeUnanswered: flag(
      v.prioritizeUnanswered,
      DEFAULT_SETTINGS.prioritizeUnanswered,
    ),
    lastRange: sanitizeRange(v.lastRange),
    lastKnownRounds: Array.isArray(v.lastKnownRounds)
      ? (v.lastKnownRounds as unknown[]).filter((r): r is number =>
          Number.isInteger(r),
        )
      : null,
    lastCount:
      typeof v.lastCount === "number" &&
      Number.isFinite(v.lastCount) &&
      v.lastCount >= 0
        ? Math.floor(v.lastCount)
        : DEFAULT_SETTINGS.lastCount,
    gradeEach:
      typeof v.gradeEach === "boolean"
        ? v.gradeEach
        : DEFAULT_SETTINGS.gradeEach,
  };
}

export function saveSettings(
  settings: Settings,
  storage: Storage | undefined = globalThis.localStorage,
): void {
  writeLocalJson(KEY, settings, storage);
}
