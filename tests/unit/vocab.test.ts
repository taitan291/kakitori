import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import {
  backupContents,
  BACKUP_FORMAT,
  collectBackups,
  createKanjiBackup,
  createVocabBackup,
  parseBackup,
  planMerge,
} from "../../src/domain/backup";
import { seededRng } from "../../src/domain/random";
import { parseTestId } from "../../src/domain/tests";
import { computeReview } from "../../src/domain/review";
import {
  parseRangeInput,
  sanitizeVocabRange,
  type VocabAttempt,
  type VocabSession,
} from "../../src/domain/vocab/records";
import {
  wordsSummary,
  statsByMode,
  statsByWord,
  vocabItems,
  vocabSections,
  weakVocab,
  weakWords,
} from "../../src/domain/vocab/stats";
import { latestTestId, tallyMap, triedIds } from "../../src/domain/progress";
import {
  blankInfo,
  findHits,
  isTypedCorrect,
  makeChoices,
  normalizeAnswer,
  normalizeTyped,
  parseWords,
  sentenceParts,
  spellingsByMeaning,
  splitMeaning,
  type Word,
} from "../../src/domain/vocab/words";
import {
  loadVocabDraft,
  sanitizeVocabDraft,
  saveVocabDraft,
} from "../../src/storage/vocab/drafts-repo";
import { getVocabDB, resetVocabDBConnection } from "../../src/storage/vocab/db";
import {
  clearVocabHistory,
  commitVocabSession,
  loadVocabHistory,
} from "../../src/storage/vocab/repo";
import { candidateWords, pickWords } from "../../src/screens/vocab/start";
import {
  autoGrade,
  isCapitalSlip,
  buildPaper,
  examCounts,
  expectedAnswer,
} from "../../src/domain/vocab/paper";
import {
  MODE_INFO,
  PRACTICE_MODES,
  QUIZ_MODES,
  TEST_MODES,
  WRITE_MODES,
  VOCAB_MODES,
} from "../../src/domain/vocab/modes";
import { loadSampleData } from "./helpers";

const sample = parseWords(loadSampleData().vocab);
const words = sample.words;
const w = (n: number) => words.find((x) => x.n === n) as Word;

let k = 0;
const va = (
  n: number,
  correct: boolean,
  session: number,
  mode: VocabAttempt["mode"] = "write",
): VocabAttempt => ({
  id: `v${String(++k).padStart(5, "0")}`,
  questionId: String(n),
  sessionId: `s${session}`,
  mode,
  correct,
  answeredAt: new Date(Date.UTC(2026, 11, 1, 12, session)).toISOString(),
});

describe("英単語のデータ", () => {
  it("見本データ（自作30語）が正しい", () => {
    expect(sample.errors).toEqual([]);
    expect(words).toHaveLength(30);
    expect(words.every((x) => blankInfo(x) !== null)).toBe(true);
  });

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

  it("発音記号はあれば持ち、前後の / は外す。なければ持たない", () => {
    const r = parseWords([
      { n: 1, en: "a", ja: "あ", ex: "a", exja: "あ", ipa: " /ˈæpəl/ " },
      { n: 2, en: "b", ja: "い", ex: "b", exja: "い", ipa: "" },
      { n: 3, en: "c", ja: "う", ex: "c", exja: "う" },
    ]);
    expect(r.words.map((x) => x.ipa)).toEqual(["ˈæpəl", undefined, undefined]);
    expect("ipa" in r.words[1]!).toBe(false);
  });

  it("訳を品詞と本文に分ける", () => {
    expect(splitMeaning("【名】答え【動】答える")).toEqual([
      { pos: "名", text: "" },
      { pos: null, text: "答え" },
      { pos: "動", text: "" },
      { pos: null, text: "答える" },
    ]);
  });

  it("例文の中の語を、単語の区切りで探す（大文字小文字は区別しない）", () => {
    expect(findHits("Science is fun. I like science.", "science")).toEqual([
      { start: 0, length: 7 },
      { start: 23, length: 7 },
    ]);
    // 別の単語の一部（scientist）は対象にしない
    expect(findHits("The scientist", "scien")).toEqual([]);
    expect(blankInfo(w(10))?.answer).toBe("studied");
    expect(sentenceParts(w(10)).filter((p) => p.target)).toEqual([
      { text: "studied", target: true },
    ]);
    // form でも en でも見つからなければ null（文章のモードには出さない）
    expect(
      blankInfo({ ...w(1), ex: "No match here.", form: "apple" }),
    ).toBeNull();
  });

  it("入力の比べ方は全角・大文字・前後の空白を無視する", () => {
    expect(normalizeAnswer(" Ａｐｐｌｅ ")).toBe("apple");
  });

  it("キーボードの答えの比べ方は大文字小文字を区別し、全角・空白・’ は無視する", () => {
    expect(normalizeTyped(" Ａｐｐｌｅ ")).toBe("Apple");
    expect(normalizeTyped("don’t  stop")).toBe("don't stop");
  });

  it("打った答えは、同じ訳を持つ単語のどれでも正解", () => {
    const list = [w(1), { ...w(2), ja: w(1).ja, en: "ringo" }];
    const sp = spellingsByMeaning(list);
    expect(isTypedCorrect(w(1), " apple", sp)).toBe(true);
    // 大文字小文字は区別する（2026-12-08 ユーザー要望）
    expect(isTypedCorrect(w(1), "Apple", sp)).toBe(false);
    expect(isTypedCorrect(w(1), "ringo", sp)).toBe(true);
    expect(isTypedCorrect(w(1), "aple", sp)).toBe(false);
    expect(isTypedCorrect(w(1), "", sp)).toBe(false);
  });

  it("4択は正解と、訳もつづりも違う3語", () => {
    const choices = makeChoices(
      w(1),
      "ej",
      words.slice(0, 10),
      words,
      seededRng(1),
    );
    expect(choices).toHaveLength(4);
    expect(choices.some((c) => c.n === 1)).toBe(true);
    expect(new Set(choices.map((c) => c.ja)).size).toBe(4);
    // 範囲が小さくても範囲の外から足す
    const few = makeChoices(w(1), "je", [w(1)], words, seededRng(2));
    expect(few).toHaveLength(4);
  });
});

describe("範囲", () => {
  it("入力を検査する", () => {
    expect(parseRangeInput("１", "25", 30)).toEqual({
      ok: true,
      range: { from: 1, to: 25 },
    });
    expect(parseRangeInput("", "3", 30).ok).toBe(false);
    expect(parseRangeInput("a", "3", 30).ok).toBe(false);
    expect(parseRangeInput("5", "31", 30).ok).toBe(false);
    expect(parseRangeInput("6", "5", 30).ok).toBe(false);
  });
  it("保存していた範囲を今のデータに合わせる", () => {
    expect(sanitizeVocabRange(null, 30)).toEqual({ from: 1, to: 25 });
    expect(sanitizeVocabRange({ from: 20, to: 100 }, 30)).toEqual({
      from: 20,
      to: 30,
    });
    expect(sanitizeVocabRange({ from: 40, to: 50 }, 30)).toEqual({
      from: 1,
      to: 25,
    });
  });
});

describe("出題する単語", () => {
  it("復習リストと例文の有無で絞り、count 語を選ぶ", () => {
    const review = new Set(["2", "3"]);
    expect(candidateWords(words, "flash", review).map((x) => x.n)).toEqual([
      2, 3,
    ]);
    const noSentence = [{ ...w(1), ex: "nothing" }, w(2)];
    expect(candidateWords(noSentence, "fill", null).map((x) => x.n)).toEqual([
      2,
    ]);
    expect(candidateWords(noSentence, "write", null)).toHaveLength(2);
    expect(pickWords(words, 5)).toHaveLength(5);
    expect(pickWords(words, 0)).toHaveLength(30);
  });
});

describe("テスト用の問題", () => {
  it("小テスト形式は A 3・B 3・C 4 の10問。A は答えの3語＋2語の語群を共有する", () => {
    const paper = buildPaper("exam", words, words, words, seededRng(1));
    expect(paper.numbers).toHaveLength(10);
    expect(new Set(paper.numbers).size).toBe(10);
    expect(paper.kinds).toEqual([
      ...Array(3).fill("tchoose"),
      ...Array(3).fill("tfill"),
      ...Array(4).fill("tmean"),
    ]);
    const box = paper.choices[0]!;
    expect(box).toHaveLength(5);
    expect(paper.choices[1]).toBe(box);
    for (const n of paper.numbers.slice(0, 3)) expect(box).toContain(n);
    // 語群に足した語は、ほかの問題の答えにしない
    const extra = box.filter((n) => !paper.numbers.slice(0, 3).includes(n));
    for (const n of extra) expect(paper.numbers).not.toContain(n);
    expect(paper.choices.slice(3).every((c) => c.length === 0)).toBe(true);
  });

  it("単語が少ないときは同じ割合で減らし、語群は3語以上", () => {
    expect(examCounts(10)).toEqual({ tchoose: 3, tfill: 3, tmean: 4 });
    expect(examCounts(20)).toEqual({ tchoose: 3, tfill: 3, tmean: 4 });
    expect(examCounts(5)).toEqual({ tchoose: 1, tfill: 1, tmean: 3 });
    expect(examCounts(2)).toEqual({ tchoose: 0, tfill: 0, tmean: 2 });
    const p = buildPaper("exam", words.slice(0, 5), words, words, seededRng(2));
    expect(p.kinds).toEqual(["tchoose", "tfill", "tmean", "tmean", "tmean"]);
    expect(p.choices[0]).toHaveLength(3);
  });

  it("A だけのテストは1問ごとに3語の語群", () => {
    const p = buildPaper("tchoose", [w(10), w(3)], words, words, seededRng(3));
    expect(p.kinds).toEqual(["tchoose", "tchoose"]);
    expect(p.choices[0]).toHaveLength(3);
    expect(p.choices[1]).toHaveLength(3);
    expect(p.choices[0]).toContain(10);
    expect(p.choices[1]).toContain(3);
    const b = buildPaper("tfill", [w(10)], words, words, seededRng(3));
    expect(b.choices).toEqual([[]]);
  });

  it("答えは A・B が例文の中の形、C が訳。キーボードの答えを自動で採点する", () => {
    expect(expectedAnswer(w(10), "tchoose")).toBe("studied");
    expect(expectedAnswer(w(30), "tfill")).toBe("Science");
    expect(expectedAnswer(w(4), "tmean")).toBe("【形】幸せな，うれしい");
    expect(autoGrade(w(10), "tfill", " studied ")).toBe(true);
    expect(autoGrade(w(10), "tchoose", "study")).toBe(false);
    expect(autoGrade(w(30), "tfill", "Science")).toBe(true);
    // 大文字小文字は区別する（文頭の語は大文字で始める）
    expect(autoGrade(w(10), "tfill", "Studied")).toBe(false);
    expect(autoGrade(w(30), "tfill", "science")).toBe(false);
    expect(autoGrade(w(10), "tfill", "")).toBe(false);
    // C は例文の中の意味（4 happy の和訳は「うれしかった」）なら○、ほかの訳は×、どれとも違えば自分で採点（null）
    expect(autoGrade(w(4), "tmean", "うれしい")).toBe(true);
    expect(autoGrade(w(4), "tmean", "幸せ")).toBe(false);
    expect(autoGrade(w(10), "tmean", "勉強")).toBe(true);
    expect(autoGrade(w(4), "tmean", "楽しい")).toBeNull();
    expect(autoGrade(w(4), "tmean", " ")).toBe(false);
  });

  it("先頭の大文字を小文字で打っただけの答えは△（ほかの違いは×のまま）", () => {
    expect(isCapitalSlip(w(30), "tfill", " science ")).toBe(true);
    expect(isCapitalSlip(w(30), "tchoose", "science")).toBe(true);
    expect(isCapitalSlip(w(30), "tfill", "Science")).toBe(false);
    expect(isCapitalSlip(w(30), "tfill", "sciense")).toBe(false);
    expect(isCapitalSlip(w(30), "tfill", "sCience")).toBe(false);
    expect(isCapitalSlip(w(30), "tfill", "")).toBe(false);
    // 大文字にしすぎた答えは△にしない
    expect(isCapitalSlip(w(10), "tfill", "Studied")).toBe(false);
    expect(isCapitalSlip(w(30), "tmean", "science")).toBe(false);
  });

  it("テスト用は例文に語がある単語だけ。モードは小テスト・テスト（4択）・テスト（書く）・練習に分け、前の形も名前を持つ", () => {
    const noSentence = [{ ...w(1), ex: "nothing" }, w(2)];
    expect(candidateWords(noSentence, "exam", null).map((x) => x.n)).toEqual([
      2,
    ]);
    expect(QUIZ_MODES).toEqual(["exam"]);
    expect(TEST_MODES).toEqual(["fmc", "fmcja", "smc"]);
    expect(WRITE_MODES).toEqual(["tchoose", "tfill", "tmean"]);
    expect(PRACTICE_MODES).toEqual(["flash", "ej", "je"]);
    for (const m of [
      ...QUIZ_MODES,
      ...TEST_MODES,
      ...WRITE_MODES,
      ...PRACTICE_MODES,
    ])
      expect(MODE_INFO[m].category).toBe(
        QUIZ_MODES.includes(m)
          ? "quiz"
          : TEST_MODES.includes(m)
            ? "test"
            : WRITE_MODES.includes(m)
              ? "write"
              : "practice",
      );
    for (const m of VOCAB_MODES) expect(MODE_INFO[m].id).toBe(m);
    // 名前は「（記号）形（答え方）」
    expect(MODE_INFO.fmc.title).toBe("A 空欄（4択）");
    expect(MODE_INFO.tfill.title).toBe("B 和訳（書く）");
    expect(MODE_INFO.tmean.short).toBe("C 意味");
    expect(MODE_INFO.ej.title).toBe("英→日（4択）");
    expect(MODE_INFO.exam.title).toBe("小テスト（紙面）");
    expect(MODE_INFO.write.category).toBe("legacy");
  });
});

describe("英単語の統計と復習", () => {
  const attempts = [
    va(1, false, 1),
    va(1, true, 2, "type"),
    va(2, true, 1, "ej"),
    va(150, false, 1, "flash"),
  ];
  it("単語ごと・モードごと", () => {
    const byWord = statsByWord(attempts, words);
    expect(byWord.map((s) => [s.n, s.total, s.correct])).toEqual([
      [1, 2, 1],
      [2, 1, 1],
      [150, 1, 0],
    ]);
    expect(byWord[2]?.word).toBeUndefined();
    // テスト用・練習用・前の形の順
    expect(statsByMode(attempts).map((m) => m.mode)).toEqual([
      "flash",
      "ej",
      "write",
      "type",
    ]);
    expect(wordsSummary(attempts, words)).toMatchObject({ words: 2, total: 3 });
    expect(weakWords(byWord, 2).map((s) => s.n)).toEqual([1]);
  });
  it("復習リストは漢字と同じ計算（別々の回で3回続けて正解で外れる）", () => {
    const r = computeReview(
      [va(5, false, 1), va(5, true, 2), va(5, true, 3)],
      3,
    );
    expect(r.get("5")?.streak).toBe(2);
    const done = computeReview(
      [va(5, false, 1), va(5, true, 2), va(5, true, 3), va(5, true, 4)],
      3,
    );
    expect(done.has("5")).toBe(false);
  });
});

describe("英単語のバックアップ（漢字とは別のファイル）", () => {
  const session: VocabSession = {
    id: "vs1",
    startedAt: "2026-12-01T20:00:00+09:00",
    mode: "write",
    count: 1,
    range: { from: 1, to: 25 },
    review: false,
  };
  it("英単語だけを書き出して読み込め、統合できる", () => {
    const vAttempts = [va(1, true, 1)];
    const backup = createVocabBackup(
      { sessions: [session], attempts: vAttempts },
      "2026-12-01T21:00:00+09:00",
    );
    // 漢字の記録は入れない
    expect(backup).not.toHaveProperty("attempts");
    expect(backup.kind).toBe("vocab");
    const r = parseBackup(JSON.stringify(backup));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.attempts).toEqual([]);
    expect(backupContents(r.data)).toEqual({ kanji: false, vocab: true });
    expect(r.data.vocab?.attempts).toEqual(vAttempts);
    const plan = planMerge({ sessions: [], attempts: [] }, r.data.vocab!);
    expect(plan.newAttempts).toHaveLength(1);
    const again = planMerge(
      { sessions: plan.newSessions, attempts: plan.newAttempts },
      r.data.vocab!,
    );
    expect(again.newAttempts).toHaveLength(0);
  });
  it("前の漢字と英単語が一緒のファイルも読め、両方を統合できる", () => {
    const vAttempts = [va(2, false, 1)];
    const combined = {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: "2026-12-01T21:00:00+09:00",
      sessions: [],
      attempts: [],
      vocab: { sessions: [session], attempts: vAttempts },
    };
    const r = parseBackup(JSON.stringify(combined));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.kind).toBeUndefined();
    expect(backupContents(r.data)).toEqual({ kanji: true, vocab: true });
    // 漢字のファイルと英単語のファイルを一緒に選んでも、重複は1件にまとまる
    const vocabFile = parseBackup(
      createVocabBackup({ sessions: [session], attempts: vAttempts }, "x"),
    );
    if (!vocabFile.ok) throw new Error("parse");
    const all = collectBackups([r.data, vocabFile.data]);
    expect(
      planMerge({ sessions: [], attempts: [] }, all.vocab).newAttempts,
    ).toHaveLength(1);
  });
  it("英単語のない古いファイルも読める。壊れた英単語の記録は拒否", () => {
    const old = createKanjiBackup([], [], "2026-11-17T21:00:00+09:00");
    const r = parseBackup(JSON.stringify(old));
    expect(r.ok && r.data.vocab).toBeFalsy();
    const bad = { ...old, vocab: { sessions: [], attempts: [{ id: "x" }] } };
    const rb = parseBackup(JSON.stringify(bad));
    expect(rb.ok).toBe(false);
    if (!rb.ok) expect(rb.detail).toBe("vocab.attempts[0]");
    // 英単語のファイルなのに英単語の記録がない・kind が違うものは拒否
    expect(
      parseBackup({ format: BACKUP_FORMAT, schemaVersion: 1, kind: "vocab" }),
    ).toMatchObject({ ok: false, detail: "vocab" });
    expect(parseBackup({ ...old, kind: "math" })).toMatchObject({
      ok: false,
      detail: "kind",
    });
  });
});

describe("途中の書き取りの検査", () => {
  it("答え方と打った答えがない古い保存は、手書き・空にそろえる", () => {
    const d = sanitizeVocabDraft({
      quiz: {
        sessionId: "q",
        mode: "normal",
        startedAt: "x",
        questionIds: ["1", "2"],
        index: 0,
        phase: "answering",
        grades: [],
      },
      inks: [],
      range: { from: 1, to: 2 },
    });
    expect(d?.methods).toEqual(["ink", "ink"]);
    expect(d?.typed).toEqual(["", ""]);
    // 前の形の書き取りは B（和訳つきの穴埋め）として続ける
    expect(d?.kinds).toEqual(["tfill", "tfill"]);
    expect(d?.choices).toEqual([[], []]);
    expect(d?.paperMode).toBe("tfill");
  });
});

describe("英単語の保存先", () => {
  afterEach(async () => {
    await clearVocabHistory();
    await resetVocabDBConnection();
  });
  it("確定で記録を足し、途中の書き取りを消す", async () => {
    await saveVocabDraft({
      quiz: {
        sessionId: "q1",
        mode: "normal",
        startedAt: "2026-12-01T20:00:00+09:00",
        questionIds: ["1", "2"],
        index: 0,
        phase: "answering",
        grades: [null, null],
      },
      inks: [[], []],
      range: { from: 1, to: 25 },
      methods: ["ink", "type"],
      typed: ["", "apple"],
      paperMode: "tfill",
      kinds: ["tfill", "tfill"],
      choices: [[], []],
      sheet: null,
      pageInk: [],
      savedAt: "",
    });
    const loaded = await loadVocabDraft();
    expect(loaded?.range).toEqual({ from: 1, to: 25 });
    expect(loaded?.methods).toEqual(["ink", "type"]);
    expect(loaded?.typed).toEqual(["", "apple"]);
    await commitVocabSession(
      {
        id: "q1",
        startedAt: "2026-12-01T20:00:00+09:00",
        mode: "write",
        count: 1,
        range: { from: 1, to: 25 },
        review: false,
      },
      [va(1, true, 1)],
    );
    expect(await loadVocabDraft()).toBeNull();
    const h = await loadVocabHistory();
    expect(h.attempts).toHaveLength(1);
    expect(h.sessions).toHaveLength(1);
    expect((await getVocabDB()).name).toBe("kanji-study-vocab");
  });
});

describe("画面の URL", async () => {
  const { parseRoute, routeHash } =
    await import("../../src/state/router.svelte");
  it("トップ・漢字・英単語の画面", () => {
    expect(parseRoute("")).toBe("top");
    expect(parseRoute("#/")).toBe("top");
    expect(parseRoute("#/kanji")).toBe("home");
    expect(parseRoute("#/setup")).toBe("setup");
    expect(parseRoute("#/en")).toBe("en");
    expect(parseRoute("#/en/list")).toBe("en/list");
    expect(parseRoute("#/en/nothing")).toBe("notfound");
    expect(parseRoute("#/nothing")).toBe("notfound");
    expect(parseRoute("#/notfound")).toBe("notfound");
    expect(parseRoute("#/top")).toBe("top");
    expect(routeHash("home")).toBe("#/kanji");
    expect(routeHash("top")).toBe("#/");
    expect(routeHash("en/write")).toBe("#/en/write");
  });
});

describe("英単語の統計の行と区切り", () => {
  const ws = Array.from({ length: 60 }, (_, i) => ({
    n: i + 1,
    en: `w${i + 1}`,
    ja: "訳",
    ex: "",
    exja: "",
    form: "",
  })) as unknown as Parameters<typeof vocabItems>[0];
  const attempts = [va(1, false, 1), va(1, false, 2), va(2, true, 1)];
  const review = computeReview(attempts, 3);

  it("範囲のすべての単語に状態がつき、苦手は最後が×のもの", () => {
    const items = vocabItems(ws.slice(0, 3), statsByWord(attempts, ws), review);
    expect(items.map((s) => [s.n, s.status, s.total])).toEqual([
      [1, "review", 2],
      [2, "known", 1],
      [3, "fresh", 0],
    ]);
    expect(weakVocab(items, 2).map((s) => s.n)).toEqual([1]);
  });

  it("テストがなければ25語ずつ。あれば定期テストで区切って小テストごと", () => {
    const tried = triedIds(attempts);
    const tallies = tallyMap(attempts);
    const byNumber = vocabSections(ws, [], tried, review, tallies);
    expect(byNumber[0]!.rows.map((r) => r.label)).toEqual([
      "1〜25",
      "26〜50",
      "51〜60",
    ]);
    expect(byNumber[0]!.rows[0]!.progress).toMatchObject({
      total: 25,
      known: 1,
      review: 1,
    });
    expect(byNumber[0]!.rows[0]!.answered).toMatchObject({
      total: 3,
      correct: 1,
    });
    const test = (
      id: string,
      quizzes: { name: string; words: number[]; date?: string }[],
    ) => ({
      ...parseTestId(id)!,
      quizzes,
    });
    const e = test("2026-2-2E", [
      { name: "1", date: "2026-12-08", words: [1, 2, 3] },
      { name: "2", date: "2026-12-15", words: [4, 5] },
    ]);
    const m = test("2026-2-2M", [{ name: "1", words: [6, 7] }]);
    const sections = vocabSections(
      ws.slice(0, 7),
      [e, m],
      tried,
      review,
      tallies,
    );
    // 古いテストが先
    expect(sections.map((s) => s.title)).toEqual([
      "2026年 2年 後期中間",
      "2026年 2年 後期期末",
    ]);
    expect(sections[1]!.rows[0]!.sub).toBe("12/8・1〜3");
    expect(sections[1]!.rows.map((r) => [r.label, r.ids])).toEqual([
      ["第1回", ["1", "2", "3"]],
      ["第2回", ["4", "5"]],
    ]);
    expect(sections[1]!.progress).toMatchObject({ total: 5, known: 1 });
    expect(sections[1]!.answered.total).toBe(3);
    // 大カテゴリの初め: 最後に解いた単語のテスト。記録がなければいちばん新しいテスト
    const idsOf = (t: typeof e) =>
      new Set(t.quizzes.flatMap((q) => q.words.map(String)));
    expect(latestTestId([e, m], attempts, idsOf)).toBe("2026-2-2E");
    expect(latestTestId([e, m], [va(6, true, 9)], idsOf)).toBe("2026-2-2M");
    expect(latestTestId([e, m], [], idsOf)).toBe("2026-2-2E");
    expect(latestTestId([], attempts, idsOf)).toBeNull();
  });
});
