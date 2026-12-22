import { describe, expect, it } from "vitest";
import {
  kanjiItems,
  kanjiSections,
  matchesKanji,
  overallStats,
  statsByQuestion,
  statsByRound,
  weakKanji,
  weakQuestions,
} from "../../src/domain/kanji/stats";
import { tallyMap, triedIds } from "../../src/domain/progress";
import { computeReview } from "../../src/domain/review";
import { att, loadFixtureQuestions } from "./helpers";

const qs = loadFixtureQuestions();

describe("統計", () => {
  const a = [
    att("49-1", true, 1),
    att("49-2", false, 1),
    att("50-1", false, 1),
    att("49-1", false, 2),
    att("49-2", false, 2),
    att("50-1", true, 2),
    att("99-1", true, 2),
  ];

  it("漢字ごと: 出題回数、正答回数、正答率、履歴", () => {
    const s = statsByQuestion(a, qs);
    expect(s.map((x) => x.questionId)).toEqual([
      "49-1",
      "49-2",
      "50-1",
      "99-1",
    ]);
    expect(s[0]).toMatchObject({
      total: 2,
      correct: 1,
      wrong: 1,
      rate: 0.5,
      history: [true, false],
    });
    expect(s[3]?.question).toBeUndefined(); // 削除された問題
  });

  it("回ごと", () => {
    expect(statsByRound(a)).toEqual([
      { round: 49, total: 4, correct: 1, rate: 0.25 },
      { round: 50, total: 2, correct: 1, rate: 0.5 },
      { round: 99, total: 1, correct: 1, rate: 1 },
    ]);
  });

  it("全体と直近の回", () => {
    const o = overallStats(a);
    expect(o.total).toBe(7);
    expect(o.correct).toBe(3);
    expect(o.lastSession).toMatchObject({
      sessionId: "s2",
      total: 4,
      correct: 2,
    });
    expect(overallStats([]).lastSession).toBeNull();
  });

  it("苦手な漢字: 2回以上、最後が×を先に、正答率の低い順、同率なら間違いの多い順", () => {
    const b = [
      ...a,
      att("49-5", false, 3),
      att("49-10", false, 3),
      att("49-10", true, 4),
      att("49-10", false, 5),
      att("49-10", true, 6),
    ];
    const weak = weakQuestions(statsByQuestion(b, qs), 2).map(
      (x) => x.questionId,
    );
    // 最後が×: 49-2（0/2）, 49-1（1/2）。最後が○: 49-10（2/4、間違い2）, 50-1（1/2、間違い1）。49-5 は1回なので除く
    expect(weak).toEqual(["49-2", "49-1", "49-10", "50-1"]);
  });

  it("範囲の行: まだ解いていない問題も入り、状態がつく。苦手は範囲の中だけ", () => {
    const list = qs.filter((q) => q.round === 49).slice(0, 3); // 49-1, 49-2, 49-5
    const items = kanjiItems(list, statsByQuestion(a, qs), computeReview(a, 3));
    expect(items.map((s) => [s.id, s.status, s.total])).toEqual([
      ["49-1", "review", 2],
      ["49-2", "review", 2],
      ["49-5", "fresh", 0],
    ]);
    expect(items[0]!.history).toEqual([true, false]);
    expect(weakKanji(items, 2).map((s) => s.id)).toEqual(["49-2", "49-1"]);
  });

  it("回ごとの行を定期テストで区切る", () => {
    const list = qs.filter((q) => q.round === 49 || q.round === 50);
    const tried = triedIds(a);
    const review = computeReview(a, 3);
    const sections = kanjiSections(
      list,
      [{ id: "2026-2-2M", year: 2026, grade: 2, term: "2M", rounds: [49] }],
      tried,
      review,
      tallyMap(a),
    );
    expect(sections.map((s) => s.title)).toEqual([
      "2026年 2年 後期中間",
      "そのほか",
    ]);
    expect(sections[0]!.rows[0]).toMatchObject({ key: "49", label: "第49回" });
    expect(sections[0]!.rows[0]!.progress.total).toBe(
      list.filter((q) => q.round === 49).length,
    );
    // 第49回の正答率（49-1: ○×、49-2: ××）と、テスト全体の数
    expect(sections[0]!.rows[0]!.answered).toMatchObject({
      total: 4,
      correct: 1,
    });
    expect(sections[0]!.answered.total).toBe(4);
    expect(sections[1]!.answered.total).toBe(2);
  });

  it("1つずつの一覧で探す（ひらがなでも読みが見つかる）", () => {
    const items = kanjiItems(qs, [], new Map());
    const q = qs[0]!;
    const hira = q.yomi.replace(/[ァ-ヶ]/g, (c) =>
      String.fromCharCode(c.charCodeAt(0) - 0x60),
    );
    expect(matchesKanji(items[0]!, hira)).toBe(true);
    expect(matchesKanji(items[0]!, q.kanji)).toBe(true);
    expect(matchesKanji(items[0]!, "存在しない文字列")).toBe(false);
    expect(matchesKanji(items[0]!, "")).toBe(true);
  });
});
