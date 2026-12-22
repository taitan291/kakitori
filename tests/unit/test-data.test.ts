import { describe, expect, it } from "vitest";
import {
  buildData,
  parseCocetCsv,
  parseCsv,
  toCsv,
} from "../../scripts/lib/data-layout";
import {
  cocetTestWords,
  compareTests,
  formatWordList,
  parseTestId,
  parseTestIndex,
  parseWordList,
  quizLabel,
  testLabel,
  groupRoundsByTest,
  pickedTests,
  pickedWords,
  picksLabel,
  setTestPick,
  toggleQuizPick,
  type CocetTest,
  type KanjiTest,
} from "../../src/domain/tests";
import { vocabSections } from "../../src/domain/vocab/stats";
import { tallyMap, triedIds } from "../../src/domain/progress";
import type { VocabAttempt } from "../../src/domain/vocab/records";
import { loadSampleData } from "./helpers";

const kanji = (round: number, n: number, kanji: string) => ({
  [round]: {
    [n]: { kanji, yomi: "ヨミ", furu: "ヨミの文。", imi: "意味" },
  },
});
const CSV =
  'n,en,ja,ex,exja,form\n1,apple,【名】りんご,"I eat an apple, every day.",毎日りんご,apple\n2,book,【名】本,A book.,本,book\n3,cat,【名】ねこ,A cat.,ねこ,cat\n';

describe("テストID", () => {
  it("年-学年-定期テストを読む（略号でも日本語でもよい）", () => {
    expect(parseTestId("2026-2-後期期末")).toEqual({
      id: "2026-2-後期期末",
      year: 2026,
      grade: 2,
      term: "後期期末",
    });
    expect(parseTestId("2026-2-2E")?.term).toBe("2E");
    expect(parseTestId("2026-後期期末")).toBeNull();
    expect(parseTestId("26-2-ES")).toBeNull();
  });

  it("略号は日本語の名前で表示し、新しいテストを先に並べる", () => {
    expect(testLabel(parseTestId("2026-2-2E")!)).toBe("2026年 2年 後期期末");
    const ids = [
      "2026-2-1M",
      "2026-2-2E",
      "2025-1-2E",
      "2026-2-1E",
      "2026-2-2M",
    ];
    expect(
      ids
        .map((id) => parseTestId(id)!)
        .sort(compareTests)
        .map((t) => t.id),
    ).toEqual([
      "2026-2-2E",
      "2026-2-2M",
      "2026-2-1E",
      "2026-2-1M",
      "2025-1-2E",
    ]);
  });
});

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

  it("小テストの名前は回と日付", () => {
    expect(quizLabel({ name: "1", date: "2026-12-08" })).toBe(
      "第1回（12月8日）",
    );
    expect(quizLabel({ name: "3" })).toBe("第3回");
    expect(quizLabel({ name: "まとめ" })).toBe("まとめ");
  });

  it("短く書き直せる", () => {
    expect(formatWordList([5, 1, 2, 3, 8, 9])).toBe("1〜3, 5, 8〜9");
  });
});

describe("CSV", () => {
  it("引用符の中のカンマと改行、二重の引用符を読む", () => {
    expect(parseCsv('a,"b,c","d\n""e"""\r\nx,y,z\n\n')).toEqual([
      ["a", "b,c", 'd\n"e"'],
      ["x", "y", "z"],
    ]);
  });

  it("書き出したものを読み戻せる", () => {
    const rows = [
      ["n", "ex"],
      ["1", 'He said, "hi"'],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it("coset.csv を単語にする", () => {
    const { words, errors } = parseCocetCsv(CSV);
    expect(errors).toEqual([]);
    expect(words.map((w) => w.en)).toEqual(["apple", "book", "cat"]);
    expect(words[0]?.ex).toBe("I eat an apple, every day.");
    expect(parseCocetCsv("n,en\n1,a\n").errors[0]).toMatch(/ja, ex, exja/);
  });

  it("coset.csv の発音記号の列 ipa を読む（なくてもよい）", () => {
    const { words, errors } = parseCocetCsv(
      "n,en,ja,ex,exja,form,ipa\n1,apple,【名】りんご,An apple.,りんご,apple,ˈæpəl\n2,book,【名】本,A book.,本,book,\n",
    );
    expect(errors).toEqual([]);
    expect(words.map((w) => w.ipa)).toEqual(["ˈæpəl", undefined]);
  });
});

describe("問題データのリポジトリからサイトのデータを作る", () => {
  const files = (extra: Record<string, string> = {}) =>
    new Map(
      Object.entries({
        "kanji/2026-2-1E/kanji.json": JSON.stringify(kanji(49, 1, "漢字")),
        "kanji/2026-2-2M/kanji.json": JSON.stringify(kanji(50, 1, "字")),
        "coset/coset.csv": CSV,
        "coset/2026-2-2M.json": JSON.stringify({ "2": [3], "1": "1-2" }),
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
      { name: "1", words: [1, 2] },
      { name: "2", words: [3] },
    ]);
  });

  it("回がテストをまたいで重なったら失敗する", () => {
    const d = buildData(
      files({
        "kanji/2027-3-1M/kanji.json": JSON.stringify(kanji(49, 2, "語")),
      }),
    );
    expect(d.errors.join("\n")).toMatch(/第49回が 2026-2-1E にもあります/);
  });

  it("名前の形、CSV にない番号、壊れた JSON を見つける", () => {
    const d = buildData(
      files({
        "kanji/後期/kanji.json": JSON.stringify(kanji(60, 1, "語")),
        "coset/2026-2-2E.json": JSON.stringify({ "1": "1-5" }),
        "coset/2026-2-1M.json": "{",
      }),
    );
    const text = d.errors.join("\n");
    expect(text).toMatch(/kanji\/後期\/kanji\.json: フォルダー名/);
    expect(text).toMatch(/番号 4, 5 が coset\/coset\.csv にありません/);
    expect(text).toMatch(/2026-2-1M\.json: JSON として読めません/);
  });

  it("小テストに日付を付けられる。日付の形が違えば失敗する", () => {
    const d = buildData(
      files({
        "coset/2026-2-2M.json": JSON.stringify({
          "1": { date: "2026-12-08", words: "1-2" },
          "2": [3],
        }),
      }),
    );
    expect(d.errors).toEqual([]);
    expect(d.index.coset[0]?.quizzes).toEqual([
      { name: "1", date: "2026-12-08", words: [1, 2] },
      { name: "2", words: [3] },
    ]);
    const bad = buildData(
      files({
        "coset/2026-2-2M.json": JSON.stringify({
          "1": { date: "12/8", words: "1-2" },
          "2": { date: "2026-02-30", words: "3" },
        }),
      }),
    );
    expect(bad.errors.filter((e) => /date は/.test(e))).toHaveLength(2);
  });

  it("coset.csv がなければ失敗する", () => {
    const f = files();
    f.delete("coset/coset.csv");
    expect(buildData(f).errors).toContain("coset/coset.csv がありません");
  });

  it("見本（example/）はエラーなくまとまる", () => {
    const d = loadSampleData();
    expect(d.errors).toEqual([]);
    expect(Object.values(d.questions).flatMap(Object.keys)).toHaveLength(129);
    expect(d.index.kanji).toHaveLength(2);
    expect(d.index.coset).toHaveLength(2);
  });
});

describe("テストの一覧（tests.json）", () => {
  it("壊れた項目を除いて読む", () => {
    const index = parseTestIndex({
      kanji: [
        { id: "2026-2-2M", rounds: [1] },
        { id: "x", rounds: [] },
      ],
      coset: [
        {
          id: "2026-2-2M",
          quizzes: [{ name: "1", words: [1, 2] }, { name: 2 }],
        },
      ],
    });
    expect(index.kanji.map((t) => t.id)).toEqual(["2026-2-2M"]);
    expect(index.coset[0]?.quizzes).toEqual([{ name: "1", words: [1, 2] }]);
    expect(parseTestIndex(null)).toEqual({ kanji: [], coset: [] });
  });

  it("選んだ小テストの単語と、テスト・小テストごとの統計", () => {
    const test = {
      ...parseTestId("2026-2-2M")!,
      quizzes: [
        { name: "1", words: [1, 2] },
        { name: "2", words: [2, 3] },
      ],
    };
    expect(cocetTestWords(test, null)).toEqual([1, 2, 3]);
    expect(cocetTestWords(test, ["2"])).toEqual([2, 3]);
    const a = (n: number, correct: boolean): VocabAttempt => ({
      id: `${n}-${String(correct)}-${Math.random()}`,
      questionId: String(n),
      sessionId: "s",
      mode: "ej",
      correct,
      answeredAt: "2026-12-02T00:00:00Z",
    });
    const attempts = [a(1, true), a(1, false), a(3, true), a(9, true)];
    const words = [1, 2, 3, 9].map((n) => ({ n })) as unknown as Parameters<
      typeof vocabSections
    >[0];
    const sections = vocabSections(
      words,
      [test],
      triedIds(attempts),
      new Map(),
      tallyMap(attempts),
    );
    // 大カテゴリは定期テスト、小カテゴリは小テスト。テストにない単語は最後
    expect(
      sections.map((s) => [s.title, s.answered.total, s.progress.known]),
    ).toEqual([
      ["2026年 2年 後期中間", 3, 2],
      ["テストにない単語", 1, 1],
    ]);
    expect(
      sections[0]!.rows.map((r) => [
        r.label,
        r.answered.total,
        r.progress.known,
      ]),
    ).toEqual([
      ["第1回", 2, 1],
      ["第2回", 1, 1],
    ]);
  });
});

describe("定期テストで区切る", () => {
  const kt = (id: string, rounds: number[]): KanjiTest => ({
    ...parseTestId(id)!,
    rounds,
  });
  it("回をテストごとに分ける（古いテストから。どのテストにもない回は最後）", () => {
    const tests = [
      kt("2026-2-2M", [52, 53, 54]),
      kt("2026-2-1E", [49, 50, 51]),
    ];
    expect(
      groupRoundsByTest([49, 50, 52, 54, 60], tests).map((g) => [
        g.test?.id ?? null,
        g.rounds,
      ]),
    ).toEqual([
      ["2026-2-1E", [49, 50]],
      ["2026-2-2M", [52, 54]],
      [null, [60]],
    ]);
    // 回のないテストは出さない
    expect(groupRoundsByTest([52], tests).map((g) => g.test?.id)).toEqual([
      "2026-2-2M",
    ]);
  });

  const ct = (id: string, quizzes: [string, number[]][]): CocetTest => ({
    ...parseTestId(id)!,
    quizzes: quizzes.map(([name, words]) => ({ name, words })),
  });
  const e = ct("2026-2-2E", [
    ["1", [5, 6]],
    ["2", [7, 8]],
  ]);
  const m = ct("2026-2-2M", [
    ["1", [1, 2]],
    ["2", [3, 4, 5]],
  ]);
  const tests = [e, m];

  it("いくつかのテストをまたいで単語を選ぶ", () => {
    expect(
      pickedWords(tests, { "2026-2-2E": null, "2026-2-2M": ["2"] }),
    ).toEqual([3, 4, 5, 6, 7, 8]);
    expect(pickedWords(tests, { nothing: null })).toEqual([]);
    expect(
      pickedTests(tests, { "2026-2-2M": [], "2026-2-2E": null }).map(
        (t) => t.id,
      ),
    ).toEqual(["2026-2-2E"]);
    expect(picksLabel(tests, { "2026-2-2E": null, "2026-2-2M": ["2"] })).toBe(
      "2026年 2年 後期期末、2026年 2年 後期中間 第2回",
    );
  });

  it("小テスト・テストを選ぶ・外す", () => {
    let p = toggleQuizPick({}, m, "1");
    expect(p).toEqual({ "2026-2-2M": ["1"] });
    p = toggleQuizPick(p, m, "2");
    expect(p).toEqual({ "2026-2-2M": null });
    p = toggleQuizPick(p, m, "1");
    expect(p).toEqual({ "2026-2-2M": ["2"] });
    p = toggleQuizPick(p, m, "2");
    expect(p).toEqual({});
    p = setTestPick(p, e, null);
    expect(p).toEqual({ "2026-2-2E": null });
    expect(setTestPick(p, e, undefined)).toEqual({});
  });
});
