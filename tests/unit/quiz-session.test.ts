import { describe, expect, it } from "vitest";
import {
  canConfirm,
  confirm,
  finish,
  frontier,
  giveUp,
  goTo,
  grade,
  reveal,
  startQuiz,
  wrongQuestionIds,
} from "../../src/domain/quiz-session";

const start = (each = false) =>
  startQuiz({
    sessionId: "s1",
    mode: "normal",
    startedAt: "2026-11-17T20:00:00+09:00",
    questionIds: ["49-1", "49-2", "50-1"],
    each,
  });

describe("出題の状態遷移", () => {
  it("全問に○×が付くまで確定できない", () => {
    let s = finish(start());
    s = grade(s, 0, true);
    s = grade(s, 1, false);
    expect(canConfirm(s)).toBe(false);
    expect(confirm(s, "t", () => "x")).toBeNull();
    s = grade(s, 2, true);
    s = grade(s, 2, false); // 付け直し
    const r = confirm(s, "2026-11-17T20:10:00+09:00", () => "x");
    expect(r?.attempts.map((a) => [a.questionId, a.correct])).toEqual([
      ["49-1", true],
      ["49-2", false],
      ["50-1", false],
    ]);
    expect(r?.session).toMatchObject({ id: "s1", count: 3, mode: "normal" });
    expect(wrongQuestionIds(s)).toEqual(["49-2", "50-1"]);
  });

  it("1問ずつ採点: まだ○×のない最初の問題より先には進めず、答え合わせもできない", () => {
    let s = start(true);
    expect(grade(s, 0, true).grades[0]).toBeNull();
    expect(goTo(s, 2).index).toBe(0);
    expect(reveal(s, 1).revealed).toEqual([false, false, false]);
    s = grade(reveal(s, 0), 0, false);
    expect(frontier(s)).toBe(1);
    expect(goTo(s, 2).index).toBe(1);
    expect(goTo(s, 0).index).toBe(0);
  });

  it("分からない: ×で決まり、付け直せない。1問ずつ採点なら答え合わせもしたことになる", () => {
    let s = finish(giveUp(start(), 1));
    s = grade(s, 1, true);
    expect(s.grades).toEqual([null, false, null]);

    const each = start(true);
    expect(giveUp(each, 2)).toBe(each); // 先の問題には押せない
    expect(giveUp(each, 0)).toMatchObject({
      revealed: [true, false, false],
      grades: [false, null, null],
    });
  });
});
