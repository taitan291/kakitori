import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { parseWords } from "../../src/domain/vocab/words";
import { kanjiQuiz } from "../../src/state/kanji/quiz.svelte";
import { history } from "../../src/state/kanji/history.svelte";
import { vocabQuiz } from "../../src/state/vocab/quiz.svelte";
import { vocabHistory } from "../../src/state/vocab/history.svelte";
import { vocabResult } from "../../src/state/vocab/result.svelte";
import { vocabWords } from "../../src/state/vocab/words.svelte";
import { kanjiDB } from "../../src/storage/kanji/db";
import { vocabDB } from "../../src/storage/vocab/db";
import type { Op } from "../../src/handwriting/strokes";
import { settings } from "../../src/state/settings.svelte";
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
    expect(await kanjiDB.drafts.load()).toBeNull();
  });

  it("英単語のテスト: キーボードの問題は採点に進むと自動で○×が付き、記録は問題の形（A・B・C）になる", async () => {
    vocabWords.list = parseWords(loadSampleData().vocab).words;
    await vocabHistory.load();
    // 1 apple、10 study（文中は studied）、4 happy（幸せな，うれしい）、8 small（小さい）
    await vocabQuiz.start(
      {
        mode: "exam",
        numbers: [1, 10, 4, 8],
        kinds: ["tchoose", "tfill", "tmean", "tmean"],
        choices: [[1, 2, 3, 5], [], [], []],
      },
      { from: 1, to: 10 },
      false,
    );
    expect(vocabQuiz.route).toBe("en/write");
    vocabQuiz.setInk(0, stroke);
    vocabQuiz.setMethod(1, "type");
    vocabQuiz.setTyped(1, "studied");
    vocabQuiz.setTyped(2, "うれしい");
    vocabQuiz.setTyped(3, "ちいさな");
    expect(vocabQuiz.blanks()).toEqual([]);

    await vocabQuiz.suspend();
    await vocabQuiz.checkPending();
    const saved = await vocabDB.drafts.load();
    expect(saved?.typed[1]).toBe("studied");
    expect(saved?.kinds).toEqual(["tchoose", "tfill", "tmean", "tmean"]);
    expect(saved?.choices[0]).toEqual([1, 2, 3, 5]);
    expect(saved?.paperMode).toBe("exam");
    vocabQuiz.resumePending();
    expect(vocabQuiz.methods).toEqual(["ink", "type", "type", "type"]);
    expect(vocabQuiz.kinds).toEqual(["tchoose", "tfill", "tmean", "tmean"]);

    await vocabQuiz.finish();
    expect(vocabQuiz.route).toBe("en/grade");
    // C で訳と一致しないものは自分で採点する
    expect(vocabQuiz.quiz?.grades).toEqual([null, true, true, null]);
    expect(vocabQuiz.quiz?.index).toBe(0);
    vocabQuiz.grade(0, false);
    vocabQuiz.grade(3, true);
    expect(await vocabQuiz.confirm()).toBe(true);
    // 英単語は結果を vocabResult に渡して回を閉じる
    expect(vocabQuiz.quiz).toBeNull();
    expect(vocabResult.value?.wrong).toEqual([1]);
    expect(vocabResult.value?.mode).toBe("exam");
    expect(vocabHistory.attempts.slice(-4).map((x) => x.mode)).toEqual([
      "tchoose",
      "tfill",
      "tmean",
      "tmean",
    ]);
    expect(vocabHistory.sessions.at(-1)?.mode).toBe("exam");
    expect(await vocabDB.drafts.load()).toBeNull();
  });

  it("1問ずつ採点（漢字）: 答え合わせした問題だけ○×を付けられ、先へは進めず、中断しても続きから", async () => {
    settings.update({ gradeEach: true });
    try {
      await history.load();
      const before = history.attempts.length;
      await kanjiQuiz.start(["49-1", "49-2"], "normal");
      expect(kanjiQuiz.each).toBe(true);
      kanjiQuiz.setInk(0, stroke);
      // 答え合わせ前は○×を付けられず、次の問題へも進めない
      kanjiQuiz.grade(0, true);
      expect(kanjiQuiz.quiz?.grades).toEqual([null, null]);
      kanjiQuiz.goTo(1);
      expect(kanjiQuiz.quiz?.index).toBe(0);

      kanjiQuiz.reveal(0);
      expect(kanjiQuiz.revealedAt(0)).toBe(true);
      kanjiQuiz.grade(0, true);
      kanjiQuiz.goTo(1);
      expect(kanjiQuiz.quiz?.index).toBe(1);
      expect(kanjiQuiz.revealedAt(1)).toBe(false);
      expect(kanjiQuiz.allGraded).toBe(false);
      expect(await kanjiQuiz.confirmEach()).toBe(false);

      await kanjiQuiz.suspend();
      await kanjiQuiz.checkPending();
      kanjiQuiz.resumePending();
      expect(kanjiQuiz.each).toBe(true);
      expect(kanjiQuiz.quiz?.grades).toEqual([true, null]);
      expect(kanjiQuiz.route).toBe("answer");

      kanjiQuiz.reveal(1);
      kanjiQuiz.grade(1, false);
      expect(await kanjiQuiz.confirmEach()).toBe(true);
      expect(kanjiQuiz.route).toBe("result");
      expect(history.attempts.length).toBe(before + 2);
      expect(history.attempts.slice(-2).map((a) => a.correct)).toEqual([
        true,
        false,
      ]);
      expect(await kanjiDB.drafts.load()).toBeNull();
    } finally {
      settings.update({ gradeEach: false });
    }
  });

  it("1問ずつ採点（英単語）: キーボードの答えは答え合わせで自動で○×が付き、大文字小文字を区別する", async () => {
    vocabWords.list = parseWords(loadSampleData().vocab).words;
    await vocabHistory.load();
    settings.update({ gradeEach: true });
    try {
      await vocabQuiz.start(
        {
          mode: "tfill",
          numbers: [10, 10],
          kinds: ["tfill", "tfill"],
          choices: [[], []],
        },
        { from: 1, to: 10 },
        false,
      );
      expect(vocabQuiz.each).toBe(true);
      vocabQuiz.setMethod(0, "type");
      vocabQuiz.setTyped(0, "Studied");
      vocabQuiz.reveal(0);
      expect(vocabQuiz.quiz?.grades).toEqual([false, null]);
      vocabQuiz.goTo(1);
      vocabQuiz.setTyped(1, "studied");
      vocabQuiz.reveal(1);
      expect(vocabQuiz.quiz?.grades).toEqual([false, true]);
      // 自動の○×は付け直せる
      vocabQuiz.grade(0, true);
      expect(await vocabQuiz.confirmEach()).toBe(true);
      expect(vocabResult.value?.wrong).toEqual([]);
    } finally {
      settings.update({ gradeEach: false });
    }
  });

  it("先頭の大文字のミスは△と見せ、記録は×と同じ。「分からない」は×のまま", async () => {
    vocabWords.list = parseWords(loadSampleData().vocab).words;
    await vocabHistory.load();
    await vocabQuiz.start(
      {
        mode: "tfill",
        numbers: [30, 30, 30],
        kinds: ["tfill", "tfill", "tfill"],
        choices: [[], [], []],
      },
      { from: 30, to: 30 },
      false,
    );
    vocabQuiz.setMethod(0, "type");
    vocabQuiz.setTyped(0, "science");
    vocabQuiz.setTyped(1, "sciense");
    vocabQuiz.setTyped(2, "science");
    vocabQuiz.giveUp(2);
    await vocabQuiz.finish();
    expect(vocabQuiz.quiz?.grades).toEqual([false, false, false]);
    expect([0, 1, 2].map((i) => vocabQuiz.isTriangleAt(i))).toEqual([
      true,
      false,
      false,
    ]);
    expect(await vocabQuiz.confirm()).toBe(true);
    expect(vocabHistory.attempts.slice(-3).map((a) => a.correct)).toEqual([
      false,
      false,
      false,
    ]);
    expect(vocabResult.value?.wrong).toEqual([30, 30, 30]);
  });

  it("紙面の小テストは、1問ずつ採点の設定でも最後にまとめて採点する", async () => {
    vocabWords.list = parseWords(loadSampleData().vocab).words;
    settings.update({ gradeEach: true });
    try {
      await vocabQuiz.start(
        {
          mode: "exam",
          numbers: [1],
          kinds: ["tchoose"],
          choices: [[1, 2, 3]],
        },
        { from: 1, to: 10 },
        false,
        { height: 1.4, items: [], answers: [{ x: 0, y: 0, w: 0.5, h: 0.1 }] },
      );
      expect(vocabQuiz.each).toBe(false);
    } finally {
      settings.update({ gradeEach: false });
    }
  });
});
