import { migrateBackup } from "./backup-migrations";
import type { Attempt, Session } from "./types";
import {
  isVocabAttempt,
  isVocabSession,
  type VocabAttempt,
  type VocabSession,
} from "./vocab/records";
import { isObj, isStr } from "./guards";

export const BACKUP_FORMAT = "kanji-study-backup";
export const BACKUP_SCHEMA_VERSION = 1;

/**
 * 書き出すファイルの中身（仕様書 7.3）。漢字と英単語は別のファイルにする（2026-12-03〜）。
 * kind がない（それより前の）ファイルは、漢字と英単語が一緒に入っている。
 */
export type BackupKind = "kanji" | "vocab";

export interface BackupData {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  /** "kanji" は漢字だけ、"vocab" は英単語だけ。ない古いファイルは両方入り */
  kind?: BackupKind;
  exportedAt: string;
  /** 漢字の記録。英単語のファイルでは空 */
  sessions: Session[];
  attempts: Attempt[];
  /** 英単語の記録（仕様書 13.7）。漢字のファイルと、英単語を追加する前のファイルには無い */
  vocab?: VocabRecords;
}

export interface VocabRecords {
  sessions: VocabSession[];
  attempts: VocabAttempt[];
}

/** 漢字の記録を書き出すJSON（仕様書 7.3）。生データのみ。形は前の一緒のファイルと同じで、英単語が無い */
export function createKanjiBackup(
  sessions: readonly Session[],
  attempts: readonly Attempt[],
  exportedAt: string,
): BackupData {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: "kanji",
    exportedAt,
    sessions: [...sessions],
    attempts: [...attempts],
  };
}

/** 英単語の記録を書き出すJSON（仕様書 13.7）。漢字の sessions・attempts は入れない */
export function createVocabBackup(
  vocab: {
    sessions: readonly VocabSession[];
    attempts: readonly VocabAttempt[];
  },
  exportedAt: string,
): Omit<BackupData, "sessions" | "attempts"> {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    kind: "vocab",
    exportedAt,
    vocab: { sessions: [...vocab.sessions], attempts: [...vocab.attempts] },
  };
}

/** ファイル名（例: kanji-backup-2026-11-17.json、vocab-backup-2026-12-03.json）。date は "YYYY-MM-DD" */
export function backupFileName(kind: BackupKind, date: string): string {
  return `${kind}-backup-${date}.json`;
}

/** 読み込んだファイルに漢字・英単語の記録が入っているか */
export function backupContents(data: BackupData): {
  kanji: boolean;
  vocab: boolean;
} {
  return {
    kanji: data.kind !== "vocab",
    vocab: data.kind === "vocab" || data.vocab !== undefined,
  };
}

/** 読み込んだファイル（いくつでも）の記録を、漢字と英単語に分けてまとめる。重複は planMerge で除く */
export function collectBackups(list: readonly BackupData[]): {
  kanji: { sessions: Session[]; attempts: Attempt[] };
  vocab: VocabRecords;
} {
  const out = {
    kanji: { sessions: [] as Session[], attempts: [] as Attempt[] },
    vocab: { sessions: [] as VocabSession[], attempts: [] as VocabAttempt[] },
  };
  for (const d of list) {
    out.kanji.sessions.push(...d.sessions);
    out.kanji.attempts.push(...d.attempts);
    if (d.vocab) {
      out.vocab.sessions.push(...d.vocab.sessions);
      out.vocab.attempts.push(...d.vocab.attempts);
    }
  }
  return out;
}

export type ParseBackupError = "not-json" | "format" | "newer" | "invalid";

export type ParseBackupResult =
  | { ok: true; data: BackupData }
  | { ok: false; error: ParseBackupError; detail?: string };

function isAttempt(v: unknown): v is Attempt {
  return (
    isObj(v) &&
    isStr(v.id) &&
    isStr(v.questionId) &&
    isStr(v.sessionId) &&
    (v.mode === "normal" || v.mode === "review") &&
    typeof v.correct === "boolean" &&
    isStr(v.answeredAt) &&
    !Number.isNaN(Date.parse(v.answeredAt))
  );
}

function isSession(v: unknown): v is Session {
  return (
    isObj(v) &&
    isStr(v.id) &&
    isStr(v.startedAt) &&
    (v.mode === "normal" || v.mode === "review") &&
    typeof v.count === "number"
  );
}

/** 読み込んだJSONを検査する（仕様書 7.5）。古い版は変換、新しい版と format 違いは拒否 */
export function parseBackup(input: unknown): ParseBackupResult {
  let value = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, error: "not-json" };
    }
  }
  if (!isObj(value) || value.format !== BACKUP_FORMAT)
    return { ok: false, error: "format" };
  const version = value.schemaVersion;
  if (typeof version !== "number" || !Number.isInteger(version))
    return { ok: false, error: "invalid", detail: "schemaVersion" };
  if (version > BACKUP_SCHEMA_VERSION) return { ok: false, error: "newer" };
  // 英単語のファイルには漢字の記録が無いので、空として読む（渡された値は変えない）
  const migrated = { ...migrateBackup(value, version) };
  const kind = migrated.kind;
  if (kind !== undefined && kind !== "kanji" && kind !== "vocab")
    return { ok: false, error: "invalid", detail: "kind" };
  if (kind === "vocab") {
    migrated.sessions ??= [];
    migrated.attempts ??= [];
    if (migrated.vocab === undefined)
      return { ok: false, error: "invalid", detail: "vocab" };
  }
  if (!Array.isArray(migrated.sessions) || !Array.isArray(migrated.attempts))
    return { ok: false, error: "invalid" };
  const badAttempt = migrated.attempts.findIndex((a) => !isAttempt(a));
  if (badAttempt >= 0)
    return { ok: false, error: "invalid", detail: `attempts[${badAttempt}]` };
  const badSession = migrated.sessions.findIndex((s) => !isSession(s));
  if (badSession >= 0)
    return { ok: false, error: "invalid", detail: `sessions[${badSession}]` };
  let vocab: VocabRecords | undefined;
  if (migrated.vocab !== undefined) {
    const v = migrated.vocab;
    if (!isObj(v) || !Array.isArray(v.sessions) || !Array.isArray(v.attempts))
      return { ok: false, error: "invalid", detail: "vocab" };
    const badVA = v.attempts.findIndex((a) => !isVocabAttempt(a));
    if (badVA >= 0)
      return {
        ok: false,
        error: "invalid",
        detail: `vocab.attempts[${badVA}]`,
      };
    const badVS = v.sessions.findIndex((x) => !isVocabSession(x));
    if (badVS >= 0)
      return {
        ok: false,
        error: "invalid",
        detail: `vocab.sessions[${badVS}]`,
      };
    vocab = {
      sessions: v.sessions as VocabSession[],
      attempts: v.attempts as VocabAttempt[],
    };
  }
  return {
    ok: true,
    data: {
      format: BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      ...(kind ? { kind } : {}),
      exportedAt:
        typeof migrated.exportedAt === "string" ? migrated.exportedAt : "",
      sessions: migrated.sessions as Session[],
      attempts: migrated.attempts as Attempt[],
      ...(vocab ? { vocab } : {}),
    },
  };
}

export interface MergePlan<S = Session, A = Attempt> {
  /** 新しく足す記録 */
  newSessions: S[];
  newAttempts: A[];
  /** すでにあった（id が同じ）件数 */
  duplicatedSessions: number;
  duplicatedAttempts: number;
}

/** 統合の計画（仕様書 7.4）。id が同じものは同一として除く。上書きはしない */
export function planMerge<
  S extends { id: string } = Session,
  A extends { id: string } = Attempt,
>(
  current: { sessions: readonly S[]; attempts: readonly A[] },
  incoming: { sessions: readonly S[]; attempts: readonly A[] },
): MergePlan<S, A> {
  const pick = <T extends { id: string }>(
    have: readonly T[],
    add: readonly T[],
  ) => {
    const ids = new Set(have.map((x) => x.id));
    const fresh: T[] = [];
    let dup = 0;
    for (const x of add) {
      if (ids.has(x.id)) dup++;
      else {
        ids.add(x.id);
        fresh.push(x);
      }
    }
    return { fresh, dup };
  };
  const s = pick(current.sessions, incoming.sessions);
  const a = pick(current.attempts, incoming.attempts);
  return {
    newSessions: s.fresh,
    newAttempts: a.fresh,
    duplicatedSessions: s.dup,
    duplicatedAttempts: a.dup,
  };
}
