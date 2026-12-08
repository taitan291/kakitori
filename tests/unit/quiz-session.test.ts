import { describe, expect, it } from "vitest";
import {
  blankIndices,
  canConfirm,
  confirm,
  finish,
  goTo,
  grade,
  frontier,
  giveUp,
  isEach,
  isGaveUp,
  reveal,
  startQuiz,
  wrongQuestionIds,
} from "../../src/domain/quiz-session";

const start = () =>
  startQuiz({
    sessionId: "s1",
    mode: "normal",
    startedAt: "2026-11-17T20:00:00+09:00",
    questionIds: ["49-1", "49-2", "50-1"],
  });

describe("出題の状態遷移", () => {
  it("前へ・次へは範囲内に収まる", () => {
    let s = start();
    s = goTo(s, 5);
    expect(s.index).toBe(2);
    s = goTo(s, -1);
    expect(s.index).toBe(0);
  });

  it("未記入の問題の位置", () => {
    expect(blankIndices([true, false, true, false])).toEqual([1, 3]);
  });

  it("全問に○×が付くまで確定できない", () => {
    let s = finish(start());
    expect(s.phase).toBe("grading");
    s = grade(s, 0, true);
    s = grade(s, 1, false);
    expect(canConfirm(s)).toBe(false);
    expect(confirm(s, "t", () => "x")).toBeNull();
    s = grade(s, 2, true);
    s = grade(s, 2, false); // 付け直し
    expect(canConfirm(s)).toBe(true);
    let n = 0;
    const r = confirm(s, "2026-11-17T20:10:00+09:00", () => `id${n++}`);
    expect(r?.state.phase).toBe("confirmed");
    expect(r?.attempts.map((a) => [a.questionId, a.correct])).toEqual([
      ["49-1", true],
      ["49-2", false],
      ["50-1", false],
    ]);
    expect(r?.session).toMatchObject({
      id: "s1",
      count: 3,
      mode: "normal",
      finishedAt: "2026-11-17T20:10:00+09:00",
    });
    expect(wrongQuestionIds(s)).toEqual(["49-2", "50-1"]);
  });

  it("解答中は採点できない", () => {
    expect(grade(start(), 0, true).grades[0]).toBeNull();
  });

  it("問題なしでは始められない", () => {
    expect(() =>
      startQuiz({
        sessionId: "s",
        mode: "normal",
        startedAt: "t",
        questionIds: [],
      }),
    ).toThrow();
  });
});

describe("1問ずつ採点する回", () => {
  const each = () =>
    startQuiz({
      sessionId: "s1",
      mode: "normal",
      startedAt: "2026-12-08T09:00:00+09:00",
      questionIds: ["49-1", "49-2", "50-1"],
      each: true,
    });

  it("each を付けたときだけ revealed を持つ", () => {
    expect(isEach(each())).toBe(true);
    expect(isEach(start())).toBe(false);
    expect(each().revealed).toEqual([false, false, false]);
  });

  it("答え合わせした問題だけ、解答中に○×を付けられる", () => {
    let s = each();
    expect(grade(s, 0, true).grades[0]).toBeNull();
    s = reveal(s, 0);
    s = grade(s, 0, true);
    expect(s.grades[0]).toBe(true);
    expect(s.phase).toBe("answering");
    // ふつうの回は解答中に○×を付けられない
    expect(grade(start(), 0, true).grades[0]).toBeNull();
  });

  it("まだ○×のない最初の問題より先には進めず、答え合わせもできない", () => {
    let s = each();
    expect(goTo(s, 2).index).toBe(0);
    expect(reveal(s, 1).revealed).toEqual([false, false, false]);
    s = grade(reveal(s, 0), 0, false);
    expect(frontier(s)).toBe(1);
    expect(goTo(s, 2).index).toBe(1);
    expect(goTo(s, 0).index).toBe(0);
  });

  it("全問に○×が付いたら finish して確定できる", () => {
    let s = each();
    for (let i = 0; i < 3; i++) s = grade(reveal(s, i), i, i !== 1);
    expect(frontier(s)).toBe(2);
    const r = confirm(finish(s), "t", () => "x");
    expect(r?.attempts.map((a) => a.correct)).toEqual([true, false, true]);
    expect(wrongQuestionIds(r!.state)).toEqual(["49-2"]);
  });
});

describe("分からない", () => {
  it("まとめて採点の回: ×で決まり、付け直せない", () => {
    let s = giveUp(start(), 1);
    expect(isGaveUp(s, 1)).toBe(true);
    expect(s.grades).toEqual([null, false, null]);
    s = finish(s);
    s = grade(s, 1, true);
    expect(s.grades[1]).toBe(false);
    s = grade(grade(s, 0, true), 2, true);
    expect(canConfirm(s)).toBe(true);
    expect(wrongQuestionIds(s)).toEqual(["49-2"]);
  });

  it("1問ずつ採点の回: 答え合わせもしたことになり、先の問題には押せない", () => {
    const each = startQuiz({
      sessionId: "s1",
      mode: "normal",
      startedAt: "2026-11-17T20:00:00+09:00",
      questionIds: ["49-1", "49-2", "50-1"],
      each: true,
    });
    expect(giveUp(each, 2)).toBe(each);
    const s = giveUp(each, 0);
    expect(s.revealed).toEqual([true, false, false]);
    expect(s.grades).toEqual([false, null, null]);
    expect(frontier(s)).toBe(1);
  });

  it("採点中には押せない", () => {
    const s = finish(start());
    expect(giveUp(s, 0)).toBe(s);
  });
});
