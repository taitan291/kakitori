import {
  isTestKind,
  isTestMode,
  type TestKind,
  type TestMode,
} from "../../domain/vocab/modes";
import type { VocabRange } from "../../domain/vocab/records";
import { sanitizeSheet, type SheetLayout } from "../../domain/vocab/sheet";
import { sanitizeOps, type Op } from "../../handwriting/strokes";
import { sanitizeDraft, type Draft } from "../draft";
import { getVocabDB } from "./db";

export const VOCAB_DRAFT_KEY = "current";

/**
 * 手書きの書き取りの、採点前の回（仕様書 13.4）。同時に1つまで。
 * quiz の mode は「normal（範囲から）/ review（復習リストから）」の意味で使う。
 */
export interface VocabDraft extends Draft {
  range: VocabRange;
  /** 各問題の答え方（手書き / キーボード。仕様書 13.4） */
  methods: InputMethod[];
  /** キーボードで打った答え（手書きの問題は空） */
  typed: string[];
  /** テストのモード（小テスト形式なら exam。2026-12-02 から） */
  paperMode: TestMode;
  /** 各問題の形（A・B・C） */
  kinds: TestKind[];
  /** A の語群（単語の番号。B・C は空） */
  choices: number[][];
  /** 紙の小テストの紙面（仕様書 13.4.1）。null は1問ずつの画面 */
  sheet: SheetLayout | null;
  /** 紙面全体の手書き */
  pageInk: Op[];
}

export type InputMethod = "ink" | "type";

/** 書き込みが確定する（トランザクションが終わる）まで待つ。直後に閉じても消えないように */
export async function saveVocabDraft(draft: VocabDraft): Promise<void> {
  const db = await getVocabDB();
  const tx = db.transaction("draft", "readwrite");
  await Promise.all([tx.store.put(draft, VOCAB_DRAFT_KEY), tx.done]);
}

export async function loadVocabDraft(): Promise<VocabDraft | null> {
  const db = await getVocabDB();
  return sanitizeVocabDraft(await db.get("draft", VOCAB_DRAFT_KEY));
}

export function sanitizeVocabDraft(value: unknown): VocabDraft | null {
  const d = sanitizeDraft(value);
  if (!d) return null;
  const r = (value as { range?: unknown }).range as
    { from?: unknown; to?: unknown } | undefined;
  const from = Number(r?.from);
  const to = Number(r?.to);
  const range =
    Number.isInteger(from) && Number.isInteger(to) && from >= 1 && from <= to
      ? { from, to }
      : { from: 1, to: 1 };
  const v = value as {
    methods?: unknown;
    typed?: unknown;
    kinds?: unknown;
    choices?: unknown;
  };
  const n = d.quiz.questionIds.length;
  const methods = Array.from({ length: n }, (_, i): InputMethod =>
    Array.isArray(v.methods) && v.methods[i] === "type" ? "type" : "ink",
  );
  const typed = Array.from({ length: n }, (_, i) => {
    const t = Array.isArray(v.typed) ? (v.typed as unknown[])[i] : "";
    return typeof t === "string" ? t : "";
  });
  // 前の形（意味と例文を見て書く書き取り）の保存は、B（和訳つきの穴埋め）として続ける
  const kinds = Array.from({ length: n }, (_, i): TestKind => {
    const k = Array.isArray(v.kinds) ? (v.kinds as unknown[])[i] : undefined;
    return isTestKind(k) ? k : "tfill";
  });
  const choices = Array.from({ length: n }, (_, i) => {
    const c = Array.isArray(v.choices) ? (v.choices as unknown[])[i] : [];
    return Array.isArray(c)
      ? c.filter((x): x is number => Number.isInteger(x))
      : [];
  });
  const pm = (value as { paperMode?: unknown }).paperMode;
  const paperMode: TestMode =
    typeof pm === "string" && isTestMode(pm as TestMode)
      ? (pm as TestMode)
      : kinds.every((k) => k === kinds[0])
        ? kinds[0]!
        : "exam";
  const sheet = sanitizeSheet((value as { sheet?: unknown }).sheet, n);
  const pageInk = sheet
    ? sanitizeOps((value as { pageInk?: unknown }).pageInk)
    : [];
  return {
    ...d,
    range,
    methods,
    typed,
    paperMode,
    kinds,
    choices,
    sheet,
    pageInk,
  };
}

export async function deleteVocabDraft(): Promise<void> {
  const db = await getVocabDB();
  await db.delete("draft", VOCAB_DRAFT_KEY);
}
