/** 調整できる値の初期値（仕様書 12章） */
export const DEFAULT_CONFIG = {
  /** 復習リストから外れるのに必要な連続正解（別々の回で続けて正解した数） */
  graduateStreak: 3,
  /** 苦手な漢字の対象になる最低解答回数 */
  weakMinAttempts: 2,
} as const;
