import { describe, expect, it } from "vitest";
import { computeReview, latestResults } from "../../src/domain/review";
import { DEFAULT_CONFIG } from "../../src/domain/config";
import { att } from "./helpers";

/** ○× の並びを順に解いたときの、連続正解の数（リストになければ undefined） */
const streakAfter = (marks: string) =>
  computeReview(
    [...marks].map((m, i) => att("49-1", m === "○", i + 1)).reverse(), // 並び順は時刻で決まる
    DEFAULT_CONFIG.graduateStreak,
  ).get("49-1")?.streak;

describe("復習のルール（仕様書 6.1）", () => {
  it.each([
    ["○", undefined], // 間違えていなければ入らない
    ["×", 0],
    ["×○", 1],
    ["×○○", 2],
    ["×○○×", 0], // 途中の × で 0 に戻る
    ["×○○○", undefined], // 3回続けて ○ で外れる
    ["×○○○×", 0], // 外れたあとの × で、また入る
  ])("%s → 連続正解 %s", (marks, streak) => {
    expect(streakAfter(marks)).toBe(streak);
  });

  it("最後の解答: 1回間違えても、次に正解すれば ○", () => {
    const latest = latestResults([
      att("49-1", false, 1),
      att("49-2", false, 1),
      att("49-1", true, 2),
    ]);
    expect([...latest]).toEqual([
      ["49-1", true],
      ["49-2", false],
    ]);
  });
});
