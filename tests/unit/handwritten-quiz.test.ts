import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { parseWords } from "../../src/domain/vocab/words";
import { kanjiQuiz } from "../../src/state/kanji/quiz.svelte";
import { history } from "../../src/state/kanji/history.svelte";
import { vocabQuiz } from "../../src/state/vocab/quiz.svelte";
import { vocabHistory } from "../../src/state/vocab/history.svelte";
import { vocabResult } from "../../src/state/vocab/result.svelte";
import { vocabWords } from "../../src/state/vocab/words.svelte";
import { loadDraft } from "../../src/storage/kanji/drafts-repo";
import { loadVocabDraft } from "../../src/storage/vocab/drafts-repo";
import type { Op } from "../../src/handwriting/strokes";
import { loadSampleData } from "./helpers";

/** 線1本の手書き */
const stroke: Op[] = [
  {
    type: "pen",
    width: 0.016,
    points: [
      { x: 0.1, y: 0.1 },
      { x: 0.5, y: 0.5 },
    ],
  },
];

describe("手書きの回（漢字・英単語で共通の流れ）", () => {
  afterEach(async () => {
    await kanjiQuiz.discard();
    await vocabQuiz.discard();
  });

  it("漢字: 中断して再開し、採点を確定すると記録が増えて保存が消える", async () => {
    await history.load();
    const before = history.attempts.length;
    await kanjiQuiz.start(["49-1", "49-2"], "normal");
    expect(kanjiQuiz.route).toBe("answer");
    kanjiQuiz.setInk(0, stroke);
    expect(kanjiQuiz.blanks()).toEqual([1]);

    await kanjiQuiz.suspend();
    expect(kanjiQuiz.quiz).toBeNull();
    expect(kanjiQuiz.hasUnfinished).toBe(true);
    await kanjiQuiz.checkPending();
    expect(kanjiQuiz.pending?.quiz.questionIds).toEqual(["49-1", "49-2"]);
    kanjiQuiz.resumePending();
    expect(kanjiQuiz.hasInkAt(0)).toBe(true);

    await kanjiQuiz.finish();
    expect(kanjiQuiz.route).toBe("grading");
    kanjiQuiz.grade(0, true);
    expect(kanjiQuiz.canConfirm).toBe(false);
    kanjiQuiz.grade(1, false);
    expect(await kanjiQuiz.confirm()).toBe(true);
    // 漢字は確定した回を残して結果画面に出す
    expect(kanjiQuiz.route).toBe("result");
    expect(history.attempts.length).toBe(before + 2);
    expect(await loadDraft()).toBeNull();
  });

  it("英単語: キーボードの問題は採点に進むと自動で○×が付き、記録は type になる", async () => {
    vocabWords.list = parseWords(loadSampleData().vocab).words;
    await vocabHistory.load();
    const [a, b] = vocabWords.list;
    await vocabQuiz.start([a!.n, b!.n], { from: a!.n, to: b!.n }, false);
    expect(vocabQuiz.route).toBe("en/write");
    vocabQuiz.setInk(0, stroke);
    vocabQuiz.setMethod(1, "type");
    vocabQuiz.setTyped(1, b!.en.toUpperCase());
    expect(vocabQuiz.blanks()).toEqual([]);

    await vocabQuiz.suspend();
    await vocabQuiz.checkPending();
    expect((await loadVocabDraft())?.typed[1]).toBe(b!.en.toUpperCase());
    vocabQuiz.resumePending();
    expect(vocabQuiz.methods).toEqual(["ink", "type"]);

    await vocabQuiz.finish();
    expect(vocabQuiz.route).toBe("en/grade");
    expect(vocabQuiz.quiz?.grades).toEqual([null, true]);
    // 最初の手書きの問題から採点する
    expect(vocabQuiz.quiz?.index).toBe(0);
    vocabQuiz.grade(0, false);
    expect(await vocabQuiz.confirm()).toBe(true);
    // 英単語は結果を vocabResult に渡して回を閉じる
    expect(vocabQuiz.quiz).toBeNull();
    expect(vocabResult.value?.wrong).toEqual([a!.n]);
    expect(vocabHistory.attempts.slice(-2).map((x) => x.mode)).toEqual([
      "write",
      "type",
    ]);
    expect(await loadVocabDraft()).toBeNull();
  });
});
