import {
  backupFileName,
  createKanjiBackup,
  createVocabBackup,
  type BackupKind,
} from "../domain/backup";
import { localDate, toLocalIso } from "../domain/time";
import { setLastExportAt } from "../storage/meta";
import { history } from "./kanji/history.svelte";
import { vocabHistory } from "./vocab/history.svelte";

function backupFile(kind: BackupKind, now: Date): File {
  const data =
    kind === "kanji"
      ? createKanjiBackup(history.sessions, history.attempts, toLocalIso(now))
      : createVocabBackup(
          { sessions: vocabHistory.sessions, attempts: vocabHistory.attempts },
          toLocalIso(now),
        );
  return new File(
    [JSON.stringify(data, null, 2)],
    backupFileName(kind, localDate(now)),
    { type: "application/json" },
  );
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * 統計データをJSONで書き出す（仕様書 7.3）。漢字と英単語は別のファイル。
 * iPad では共有シート（「ファイル」に保存、AirDrop）を使い、使えないときはダウンロードにする。
 * kinds が2つなら、共有シートには2つのファイルを一度に渡す。
 */
export async function exportBackup(
  kinds: readonly BackupKind[],
): Promise<"shared" | "downloaded" | "cancelled"> {
  // 共有シートはタップ直後でないと開けないので、ふだんは起動時に読み込み済みのものを使う
  if (kinds.includes("vocab") && !vocabHistory.loaded)
    await vocabHistory.load();
  const now = new Date();
  const files = kinds.map((k) => backupFile(k, now));
  const done = () => kinds.forEach((k) => setLastExportAt(k, now));

  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (
    nav.canShare?.({ files }) &&
    /iPad|iPhone|Macintosh/.test(navigator.userAgent) &&
    "ontouchend" in document
  ) {
    try {
      await navigator.share({
        files,
        title: files.map((f) => f.name).join("、"),
      });
      done();
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError")
        return "cancelled";
      // 共有に失敗したらダウンロードにする
    }
  }
  for (const [i, f] of files.entries()) {
    // 続けてダウンロードすると、ブラウザが2つ目を止めることがあるので少し空ける
    if (i > 0) await new Promise((r) => setTimeout(r, 300));
    download(f);
  }
  done();
  return "downloaded";
}
