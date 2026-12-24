import { describe, expect, it } from "vitest";
import { nightsOf, progressOf, triedIds } from "../../src/domain/progress";
import { computeReview } from "../../src/domain/review";
import type { AnswerRecord } from "../../src/domain/review";

let k = 0;
/** 端末の時刻で "YYYY-MM-DD HH:mm" に解いた記録 */
const rec = (id: string, correct: boolean, at: string): AnswerRecord => ({
  id: `r${String(++k).padStart(4, "0")}`,
  questionId: id,
  correct,
  answeredAt: new Date(at.replace(" ", "T")).toISOString(),
});

describe("覚えた／復習中／まだ", () => {
  it("復習リストにあれば復習中、解いたことがあれば覚えた、なければまだ", () => {
    const a = [
      rec("a", true, "2026-12-05 20:00"),
      rec("b", false, "2026-12-05 20:01"),
    ];
    const p = progressOf(
      ["a", "b", "c", "c"],
      triedIds(a),
      computeReview(a, 3),
    );
    expect(p).toMatchObject({ total: 3, known: 1, review: 1, fresh: 1 });
    expect(p.ids).toEqual({ known: ["a"], review: ["b"], fresh: ["c"] });
  });
});

describe("夜ごと", () => {
  it("解いた夜だけを古い順に並べ、夜が終わったときの覚えた数と増減を出す", () => {
    const a = [
      rec("a", false, "2026-12-01 21:00"),
      rec("b", true, "2026-12-01 21:01"),
      // 12/2〜12/4 は勉強していない
      rec("a", true, "2026-12-05 22:00"),
      rec("c", true, "2026-12-06 00:30"), // 12/5 の夜
      rec("a", true, "2026-12-06 21:00"),
      rec("a", true, "2026-12-07 21:00"), // 3回続けて○で a が外れる
      rec("x", false, "2026-12-07 21:01"), // 範囲の外
    ];
    const n = nightsOf(a, 3, new Set(["a", "b", "c"]));
    expect(
      n.map((x) => [x.date, x.total, x.correct, x.known, x.gained]),
    ).toEqual([
      ["2026-12-01", 2, 1, 1, 1],
      ["2026-12-05", 2, 2, 2, 1],
      ["2026-12-06", 1, 1, 2, 0],
      ["2026-12-07", 1, 1, 3, 1],
    ]);
    // 新しい夜だけにしても、増減は前の夜から数える
    expect(nightsOf(a, 3, null, 1)).toMatchObject([
      { date: "2026-12-07", total: 2, known: 3, gained: 1 },
    ]);
  });
});
