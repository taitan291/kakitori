import { describe, expect, it } from "vitest";
import { latestTestId, tallyMap, triedIds } from "../../src/domain/progress";
import { seededRng } from "../../src/domain/random";
import { computeReview } from "../../src/domain/review";
import { parseTestId } from "../../src/domain/tests";
import {
  autoGrade,
  buildPaper,
  examCounts,
  isCapitalSlip,
} from "../../src/domain/vocab/paper";
import { vocabSections } from "../../src/domain/vocab/stats";
import {
  blankInfo,
  findHits,
  makeChoices,
  parseWords,
  type Word,
} from "../../src/domain/vocab/words";
import { candidateWords, pickWords } from "../../src/screens/vocab/start";
import { loadSampleData, vocabAtt } from "./helpers";

const words = parseWords(loadSampleData().vocab).words;
const w = (n: number) => words.find((x) => x.n === n) as Word;

describe("英単語のデータ", () => {
  it("不正なものはエラーにして除く", () => {
    const r = parseWords([
      { n: 1, en: "a", ja: "あ", ex: "a b", exja: "あ" },
      { n: 1, en: "b", ja: "い", ex: "b", exja: "い" },
      { n: 2, en: "", ja: "う", ex: "c", exja: "う" },
      { n: 0, en: "d", ja: "え", ex: "d", exja: "え" },
      "x",
    ]);
    expect(r.words.map((x) => x.n)).toEqual([1]);
    expect(r.words[0]?.form).toBe("a"); // form がなければ en
    expect(r.errors).toHaveLength(4);
    expect(parseWords({}).errors).toHaveLength(1);
  });

  it("例文の中の語を、単語の区切りで探す（大文字小文字は区別しない）", () => {
    expect(findHits("Science is fun. I like science.", "science")).toEqual([
      { start: 0, length: 7 },
      { start: 23, length: 7 },
    ]);
    expect(findHits("The scientist", "scien")).toEqual([]);
    expect(blankInfo(w(10))?.answer).toBe("studied");
    expect(
      blankInfo({ ...w(1), ex: "No match here.", form: "apple" }),
    ).toBeNull();
  });
});

describe("出題", () => {
  it("復習リストと例文の有無で絞り、count 語を選ぶ", () => {
    const ns = (list: Word[]) => list.map((x) => x.n);
    const review = new Set(["2", "3"]);
    expect(ns(candidateWords(words, "flash", review))).toEqual([2, 3]);
    const noSentence = [{ ...w(1), ex: "nothing" }, w(2)];
    expect(ns(candidateWords(noSentence, "exam", null))).toEqual([2]);
    expect(pickWords(words, 5)).toHaveLength(5);
    expect(pickWords(words, 0)).toHaveLength(words.length);
  });

  it("4択は正解と、訳の違う3語。範囲が小さければ範囲の外から足す", () => {
    const choices = makeChoices(w(1), "ej", [w(1)], words, seededRng(1));
    expect(choices.some((c) => c.n === 1)).toBe(true);
    expect(new Set(choices.map((c) => c.ja)).size).toBe(4);
  });

  it("小テストは A 3・B 3・C 4 の10問。A は答えの3語＋2語の語群を共有する", () => {
    const paper = buildPaper("exam", words, words, words, seededRng(1));
    expect(new Set(paper.numbers).size).toBe(10);
    expect(paper.kinds).toEqual([
      ...Array(3).fill("tchoose"),
      ...Array(3).fill("tfill"),
      ...Array(4).fill("tmean"),
    ]);
    const box = paper.choices[0]!;
    const answers = paper.numbers.slice(0, 3);
    expect(box).toHaveLength(5);
    expect(paper.choices[1]).toBe(box);
    expect(box).toEqual(expect.arrayContaining(answers));
    // 語群に足した語は、ほかの問題の答えにしない
    for (const n of box.filter((n) => !answers.includes(n)))
      expect(paper.numbers).not.toContain(n);
    // 単語が少ないときは同じ割合で減らす
    expect(examCounts(5)).toEqual({ tchoose: 1, tfill: 1, tmean: 3 });
    expect(examCounts(2)).toEqual({ tchoose: 0, tfill: 0, tmean: 2 });
  });
});

describe("キーボードの答えの採点", () => {
  // 10 の例文の中の形は studied、30 は文頭の Science
  it.each([
    [10, " ｓtudied ", true, false], // 全角と前後の空白は無視する
    [10, "study", false, false],
    [10, "Studied", false, false], // 大文字にしすぎた答えは △ にしない
    [10, "", false, false],
    [30, "Science", true, false],
    [30, "science", false, true], // 先頭の大文字を忘れただけなら △
    [30, "sciense", false, false],
  ])("%i 番に「%s」→ ○ %s、△ %s", (n, typed, correct, slip) => {
    expect(autoGrade(w(n), "tfill", typed)).toBe(correct);
    expect(isCapitalSlip(w(n), "tfill", typed)).toBe(slip);
  });
});

it("統計は定期テストで区切って小テストごと。初めに見せるのは最後に解いた単語のテスト", () => {
  const attempts = [
    vocabAtt(1, false, 1),
    vocabAtt(1, false, 2),
    vocabAtt(2, true, 1),
  ];
  const sections = (tests: Parameters<typeof vocabSections>[1]) =>
    vocabSections(
      words,
      tests,
      triedIds(attempts),
      computeReview(attempts, 3),
      tallyMap(attempts),
    );
  // テストがなければ25語ずつ
  expect(sections([])[0]!.rows.map((r) => r.label)).toEqual([
    "1〜25",
    "26〜30",
  ]);

  const e = {
    ...parseTestId("2026-2-2E")!,
    quizzes: [
      { name: "1", words: [1, 2, 3] },
      { name: "2", words: [4, 5] },
    ],
  };
  const m = {
    ...parseTestId("2026-2-2M")!,
    quizzes: [{ name: "1", words: [6, 7] }],
  };
  const [older, newer, rest] = sections([e, m]);
  expect([older, newer, rest].map((s) => s!.title)).toEqual([
    "2026年 2年 後期中間",
    "2026年 2年 後期期末",
    "テストにない単語",
  ]);
  expect(newer!.rows.map((r) => r.ids)).toEqual([
    ["1", "2", "3"],
    ["4", "5"],
  ]);
  expect(newer!.progress).toMatchObject({ total: 5, known: 1, review: 1 });
  expect(newer!.answered).toMatchObject({ total: 3, correct: 1 });

  const idsOf = (t: typeof e) =>
    new Set(t.quizzes.flatMap((q) => q.words.map(String)));
  expect(latestTestId([e, m], [vocabAtt(6, true, 9)], idsOf)).toBe("2026-2-2M");
  expect(latestTestId([e, m], [], idsOf)).toBe("2026-2-2E");
});
