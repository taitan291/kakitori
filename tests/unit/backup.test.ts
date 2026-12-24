import { describe, expect, it } from "vitest";
import {
  backupContents,
  BACKUP_FORMAT,
  collectBackups,
  createKanjiBackup,
  createVocabBackup,
  parseBackup,
  planMerge,
} from "../../src/domain/backup";
import type { Session } from "../../src/domain/types";
import type { VocabSession } from "../../src/domain/vocab/records";
import { att, vocabAtt } from "./helpers";

const AT = "2026-12-01T21:00:00+09:00";
const session: Session = {
  id: "s1",
  startedAt: AT,
  mode: "normal",
  count: 2,
};
const vocabSession: VocabSession = {
  id: "vs1",
  startedAt: AT,
  mode: "write",
  count: 1,
  range: { from: 1, to: 25 },
  review: false,
};
const attempts = [att("49-1", true, 1), att("49-2", false, 1)];
const vocabAttempts = [vocabAtt(1, true, 1)];
const kanji = createKanjiBackup([session], attempts, AT);
const vocab = createVocabBackup(
  { sessions: [vocabSession], attempts: vocabAttempts },
  AT,
);
const none = { sessions: [], attempts: [] };

/** 書き出したファイルを読み込む */
function read(file: object) {
  const r = parseBackup(JSON.stringify(file));
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

describe("バックアップ", () => {
  it("漢字と英単語を別々に書き出して読み込める", () => {
    expect(read(kanji).attempts).toEqual(attempts);
    expect(backupContents(read(kanji))).toEqual({ kanji: true, vocab: false });
    expect(read(vocab).vocab?.attempts).toEqual(vocabAttempts);
    expect(backupContents(read(vocab))).toEqual({ kanji: false, vocab: true });
  });

  it("前の漢字と英単語が一緒のファイルも読める", () => {
    const { sessions, attempts } = kanji;
    const old = read({
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: AT,
      sessions,
      attempts,
      vocab: vocab.vocab,
    });
    expect(backupContents(old)).toEqual({ kanji: true, vocab: true });
    expect(old.vocab?.attempts).toEqual(vocabAttempts);
  });

  it("同じ記録は、ファイルの間でも、2回目の統合でも1件にする", () => {
    const other = createKanjiBackup(
      [{ ...session, id: "s2" }],
      [att("50-1", true, 2)],
      AT,
    );
    const all = collectBackups([kanji, other, vocab, kanji, vocab].map(read));
    const first = planMerge(none, all.kanji);
    expect(first.newAttempts).toHaveLength(3);
    expect(first.newSessions).toHaveLength(2);
    expect(planMerge(none, all.vocab).newAttempts).toHaveLength(1);

    const again = planMerge(
      { sessions: first.newSessions, attempts: first.newAttempts },
      kanji,
    );
    expect(again.newAttempts).toHaveLength(0);
    expect(again.duplicatedAttempts).toBe(2);
  });

  it.each([
    ["新しい版", { ...kanji, schemaVersion: 2 }, { error: "newer" }],
    ["違う format", { ...kanji, format: "other" }, { error: "format" }],
    ["JSON でない", "{", { error: "not-json" }],
    [
      "壊れた漢字の記録",
      { ...kanji, attempts: [{ ...attempts[0], correct: "x" }] },
      { error: "invalid" },
    ],
    [
      "壊れた英単語の記録",
      { ...kanji, vocab: { sessions: [], attempts: [{ id: "x" }] } },
      { detail: "vocab.attempts[0]" },
    ],
    ["知らない kind", { ...kanji, kind: "math" }, { detail: "kind" }],
  ])("%sは拒否する", (_, file, reason) => {
    expect(parseBackup(file)).toMatchObject({ ok: false, ...reason });
  });
});
