import { describe, expect, it } from "vitest";
import { resolveRange, restoreRange } from "../../src/domain/kanji/range";
import {
  pickPrioritized,
  pickRandom,
  pickReview,
  priorityIds,
} from "../../src/domain/picker";
import { seededRng } from "../../src/domain/random";
import { loadFixtureQuestions } from "./helpers";

const qs = loadFixtureQuestions();
const at = (round: number, number: number) => ({ round, number });

describe("出題範囲", () => {
  it("始まり〜終わりと回を足し合わせる。重複せず、逆順の指定も受け付ける", () => {
    expect(
      resolveRange(qs, {
        spans: [{ from: at(50, 1), to: at(49, 5) }],
        rounds: [50],
      }),
    ).toEqual(["49-5", "49-10", "50-1", "50-2", "50-3"]);
  });

  const all = { spans: [], rounds: [49, 50, 52] };
  const span = { from: at(49, 5), to: at(50, 1) };
  const gone = { from: at(60, 1), to: at(61, 1) };
  it.each([
    ["前回の範囲がなければ、すべての回", null, null, all],
    [
      "今の問題データにない回と、1問も入らない始まり〜終わりは外す",
      { spans: [gone, span], rounds: [50, 51] },
      [49, 50, 51],
      { spans: [span], rounds: [50] },
    ],
    [
      "前回すべての回を選んでいたら、増えた回も選ぶ",
      { spans: [], rounds: [49, 50] },
      [49, 50],
      all,
    ],
    [
      "前回一部の回だけなら、増えた回は選ばない",
      { spans: [], rounds: [50] },
      [49, 50],
      { spans: [], rounds: [50] },
    ],
    [
      "戻した範囲に1問も入らなければ、すべての回",
      { spans: [], rounds: [53] },
      [53],
      all,
    ],
  ])("前回の範囲を戻す: %s", (_, last, known, expected) => {
    expect(restoreRange(qs, last, known)).toEqual(expected);
  });
});

describe("問題を選ぶ", () => {
  it("問題数が範囲を超えたら範囲の数まで、重複なし", () => {
    const ids = qs.map((q) => q.id);
    const picked = pickRandom(ids, 100, seededRng(2));
    expect([...picked].sort()).toEqual([...ids].sort());
  });

  it("復習は連続正解の少ないもの、次に間違いの多いものを優先", () => {
    const entries = [
      { questionId: "a", streak: 2, wrongCount: 5 },
      { questionId: "b", streak: 0, wrongCount: 1 },
      { questionId: "c", streak: 1, wrongCount: 1 },
      { questionId: "d", streak: 0, wrongCount: 3 },
    ];
    const pick = (n: number) => pickReview(entries, n, seededRng(0)).sort();
    expect(pick(1)).toEqual(["d"]);
    expect(pick(2)).toEqual(["b", "d"]);
    expect(pick(3)).toEqual(["b", "c", "d"]);
  });

  it("間違えた問題・まだ解いていない問題を優先し、足りない分を残りから選ぶ", () => {
    const ids = Array.from({ length: 20 }, (_, i) => `49-${i + 1}`);
    const latest = new Map(ids.slice(0, 18).map((id) => [id, true]));
    latest.set("49-3", false);
    const { wrong, unanswered } = priorityIds(ids, latest);
    expect(wrong).toEqual(["49-3"]);
    expect(unanswered).toEqual(["49-19", "49-20"]);

    const priority = new Set([...wrong, ...unanswered]);
    const two = pickPrioritized(ids, 2, priority, seededRng(1));
    expect(two.every((id) => priority.has(id))).toBe(true);
    const ten = pickPrioritized(ids, 10, priority, seededRng(1));
    expect(new Set(ten).size).toBe(10);
    expect(ten).toEqual(expect.arrayContaining([...priority]));
  });
});
