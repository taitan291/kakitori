import { describe, expect, it } from "vitest";
import {
  buildData,
  parseCocetCsv,
  parseCsv,
} from "../../scripts/lib/data-layout";
import {
  groupRoundsByTest,
  parseTestId,
  parseWordList,
  pickedWords,
} from "../../src/domain/tests";
import { loadSampleData } from "./helpers";

const kanji = (round: number, n: number, kanji: string) => ({
  [round]: {
    [n]: { kanji, yomi: "ヨミ", furu: "ヨミの文。", imi: "意味" },
  },
});
const CSV =
  'n,en,ja,ex,exja,form\n1,apple,【名】りんご,"I eat an apple, every day.",毎日りんご,apple\n2,book,【名】本,A book.,本,book\n3,cat,【名】ねこ,A cat.,ねこ,cat\n';

describe("単語の番号の指定", () => {
  it("範囲とカンマ区切り、全角を受け付ける", () => {
    expect(parseWordList("1-3, 5，７〜８")).toEqual({
      ok: true,
      words: [1, 2, 3, 5, 7, 8],
    });
    expect(parseWordList("3-1").ok).toBe(false);
    expect(parseWordList("a").ok).toBe(false);
    expect(parseWordList("").ok).toBe(false);
  });
});

describe("CSV", () => {
  it("引用符の中のカンマと改行、二重の引用符を読む", () => {
    expect(parseCsv('a,"b,c","d\n""e"""\r\nx,y,z\n\n')).toEqual([
      ["a", "b,c", 'd\n"e"'],
      ["x", "y", "z"],
    ]);
  });

  it("coset.csv を単語にする", () => {
    const { words, errors } = parseCocetCsv(CSV);
    expect(errors).toEqual([]);
    expect(words.map((w) => w.en)).toEqual(["apple", "book", "cat"]);
    expect(words[0]?.ex).toBe("I eat an apple, every day.");
    expect(parseCocetCsv("n,en\n1,a\n").errors[0]).toMatch(/ja, ex, exja/);
  });
});

describe("問題データのリポジトリからサイトのデータを作る", () => {
  const files = (extra: Record<string, string> = {}) =>
    new Map(
      Object.entries({
        "kanji/2026-2-1E/kanji.json": JSON.stringify(kanji(49, 1, "漢字")),
        "kanji/2026-2-2M/kanji.json": JSON.stringify(kanji(50, 1, "字")),
        "coset/coset.csv": CSV,
        "coset/2026-2-2M.json": JSON.stringify({
          "2": [3],
          "1": { date: "2026-12-08", words: "1-2" },
        }),
        "README.md": "無視する",
        ...extra,
      }),
    );

  it("テストをまとめ、一覧を作る", () => {
    const d = buildData(files());
    expect(d.errors).toEqual([]);
    expect(Object.keys(d.questions)).toEqual(["49", "50"]);
    expect(d.vocab).toHaveLength(3);
    expect(d.index.kanji.map((t) => [t.id, t.rounds])).toEqual([
      ["2026-2-2M", [50]],
      ["2026-2-1E", [49]],
    ]);
    expect(d.index.coset[0]?.quizzes).toEqual([
      { name: "1", date: "2026-12-08", words: [1, 2] },
      { name: "2", words: [3] },
    ]);
  });

  it("間違ったデータを見つける", () => {
    const { errors } = buildData(
      files({
        "kanji/2027-3-1M/kanji.json": JSON.stringify(kanji(49, 2, "語")),
        "kanji/後期/kanji.json": JSON.stringify(kanji(60, 1, "語")),
        "coset/2026-2-2E.json": JSON.stringify({ "1": "1-5" }),
        "coset/2026-2-1M.json": "{",
        "coset/2026-2-1E.json": JSON.stringify({
          "1": { date: "2026-02-30", words: "1" },
        }),
      }),
    );
    const text = errors.join("\n");
    for (const message of [
      "第49回が 2026-2-1E にもあります",
      "kanji/後期/kanji.json: フォルダー名",
      "番号 4, 5 が coset/coset.csv にありません",
      "2026-2-1M.json: JSON として読めません",
      "date は",
    ])
      expect(text).toContain(message);
  });

  it("見本（example/）はエラーなくまとまる", () => {
    const d = loadSampleData();
    expect(d.errors).toEqual([]);
    expect(Object.values(d.questions).flatMap(Object.keys)).toHaveLength(129);
    expect(d.index.kanji).toHaveLength(2);
    expect(d.index.coset).toHaveLength(2);
  });
});

it("回を定期テストごとに分ける（古いテストから。どのテストにもない回は最後）", () => {
  const tests = [
    { ...parseTestId("2026-2-2M")!, rounds: [52, 53, 54] },
    { ...parseTestId("2026-2-1E")!, rounds: [49, 50, 51] },
  ];
  expect(
    groupRoundsByTest([49, 50, 52, 60], tests).map((g) => [
      g.test?.id,
      g.rounds,
    ]),
  ).toEqual([
    ["2026-2-1E", [49, 50]],
    ["2026-2-2M", [52]],
    [undefined, [60]],
  ]);
});

it("いくつかのテストをまたいで単語を選ぶ", () => {
  const tests = [
    { ...parseTestId("2026-2-2E")!, quizzes: [{ name: "1", words: [5, 6] }] },
    {
      ...parseTestId("2026-2-2M")!,
      quizzes: [
        { name: "1", words: [1, 2] },
        { name: "2", words: [3, 4, 5] },
      ],
    },
  ];
  expect(pickedWords(tests, { "2026-2-2E": null, "2026-2-2M": ["2"] })).toEqual(
    [3, 4, 5, 6],
  );
  expect(pickedWords(tests, { nothing: null })).toEqual([]);
});
