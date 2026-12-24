import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { startQuiz } from "../../src/domain/quiz-session";
import { loadVocabSettings } from "../../src/state/vocab/settings.svelte";
import { sanitizeDraft } from "../../src/storage/draft";
import { kanjiDB } from "../../src/storage/kanji/db";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from "../../src/storage/settings";
import { vocabDB } from "../../src/storage/vocab/db";
import { sanitizeVocabDraft } from "../../src/storage/vocab/draft";
import { att } from "./helpers";

/** 端末の保存（localStorage）の代わり */
function memoryStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as Storage;
}

const quiz = startQuiz({
  sessionId: "s1",
  mode: "normal",
  startedAt: "t",
  questionIds: ["49-1", "49-2"],
});

describe("記録の保存（IndexedDB）", () => {
  it("保存先の名前は変えない（変えると、今までの記録が見えなくなる）", async () => {
    expect((await kanjiDB.get()).name).toBe("kanji-study");
    expect((await vocabDB.get()).name).toBe("kanji-study-vocab");
  });

  it("確定で記録が増え、途中の回が消える", async () => {
    await kanjiDB.drafts.save({ quiz, inks: [[], []], savedAt: "t" });
    expect(await kanjiDB.drafts.load()).not.toBeNull();
    await kanjiDB.commit(
      { id: "s1", startedAt: "t", mode: "normal", count: 2 },
      [att("49-1", true, 1), att("49-2", false, 1)],
    );
    expect(await kanjiDB.drafts.load()).toBeNull();
    const h = await kanjiDB.load();
    expect(h.attempts).toHaveLength(2);
    expect(h.sessions).toHaveLength(1);
  });
});

describe("途中の回の検査", () => {
  it("位置と採点の長さをそろえ、壊れたものは捨てる", () => {
    const d = sanitizeDraft({
      quiz: { ...quiz, index: 9, grades: [true] },
      inks: null,
      savedAt: 1,
    });
    expect(d).toMatchObject({
      quiz: { index: 1, grades: [true, null] },
      inks: [[], []],
      savedAt: "",
    });
    for (const bad of [{ phase: "confirmed" }, { questionIds: [] }])
      expect(sanitizeDraft({ quiz: { ...quiz, ...bad } })).toBeNull();
    expect(sanitizeDraft(null)).toBeNull();
  });

  it("「分からない」を押した問題は×のまま読む", () => {
    const d = sanitizeDraft({
      quiz: { ...quiz, grades: [true, true], gaveUp: [false, true] },
      inks: [],
      savedAt: "t",
    });
    expect(d?.quiz.grades).toEqual([true, false]);
  });

  it("答え方と問題の形がない古い英単語の保存は、手書きの B（和訳つきの穴埋め）として続ける", () => {
    expect(
      sanitizeVocabDraft({
        quiz: { ...quiz, questionIds: ["1", "2"] },
        inks: [],
        range: { from: 1, to: 2 },
      }),
    ).toMatchObject({
      methods: ["ink", "ink"],
      typed: ["", ""],
      kinds: ["tfill", "tfill"],
      paperMode: "tfill",
    });
  });
});

describe("設定", () => {
  const KEY = "kanji-study:settings";

  it("保存して読める", () => {
    const s = memoryStorage();
    const saved = {
      ...DEFAULT_SETTINGS,
      penOnly: true,
      lastCount: 0, // 0 は「すべて」
      lastRange: { spans: [], rounds: [49] },
      lastKnownRounds: [49, 50],
    };
    saveSettings(saved, s);
    expect(loadSettings(s)).toEqual(saved);
  });

  it("壊れていても、保存が使えない端末でも、初期値で動く", () => {
    const denied = () => {
      throw new Error("denied");
    };
    for (const s of [
      memoryStorage({ [KEY]: "{bad" }),
      memoryStorage({ [KEY]: '{"penWidth":"huge","lastCount":-1}' }),
      { getItem: denied, setItem: denied } as unknown as Storage,
    ])
      expect(loadSettings(s)).toEqual(DEFAULT_SETTINGS);
  });

  it.each([
    [{ test: "2026-2-2E", quizzes: ["1"] }, { "2026-2-2E": ["1"] }],
    [{ test: "2026-2-2E", quizzes: null }, { "2026-2-2E": null }],
    [
      { picks: { "2026-2-2M": ["2"], bad: 3 }, test: "old" },
      { "2026-2-2M": ["2"] },
    ],
  ])("英単語のテストの範囲は、前の形も読む %#", (saved, picks) => {
    const s = memoryStorage({
      "kanji-study:vocab-settings": JSON.stringify(saved),
    });
    expect(loadVocabSettings(s).picks).toEqual(picks);
  });
});
