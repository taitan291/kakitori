/**
 * 問題データ（教材をもとにした非公開データ）を public/data/ に用意する（仕様書 9.6）。
 * 本物は非公開リポジトリ taitan291/kakitori-data にあり、このリポジトリには入れない。
 *
 * kakitori-data のファイル（テストIDは「年-学年-定期テスト」）:
 *   - kanji/<テストID>/kanji.json … そのテストの漢字の問題
 *   - coset/coset.csv             … COCET の一覧
 *   - coset/<テストID>.json       … そのテストに出る COCET の小テストと番号
 * これを scripts/lib/data-layout.ts でまとめ、public/data/ の questions.json・vocab.json・tests.json を作る。
 * サイトは英単語を、vocab.json を2つに分けた vocab-words.json（単語・訳）と vocab-sentences.json（例文）で読む。
 * 分ける前の vocab.json も、更新する前の版を開いている端末のために残す。
 * 見本は example/ にある（同じ並び。自作の漢字・英単語）。
 *
 * 取ってくる先（上から順に試す）:
 *   1. KANJI_DATA_DIR  … 手元に clone した kakitori-data のフォルダー
 *   2. KANJI_DATA_TAKEN … GitHub のトークン（kakitori-data の Contents を読めるもの）
 *   3. すでに public/data/ に全部ある … そのまま使う（手元で一度取ったもの）
 *   4. どれもない … 見本（example/）を使う
 *
 * Cloudflare Pages の本番ビルド（main）で本物が取れないときは、見本のまま公開しないよう失敗させる。
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { splitSentences } from "../src/domain/vocab/words.ts";
import { buildData, isDataPath, readDataDir } from "./lib/data-layout.ts";

const OUT_DIR = "public/data";
const OUTPUTS = [
  "questions.json",
  "vocab.json",
  "vocab-words.json",
  "vocab-sentences.json",
  "tests.json",
];
let repo = process.env.KANJI_DATA_REPO ?? "taitan291/kakitori-data";
/** リポジトリの名前を変える前の名前（変えたあとは GitHub が新しい名前へ転送する） */
const OLD_REPO = "taitan291/kanji-study-dict";
const ref = process.env.KANJI_DATA_REF ?? "main";
const isProduction =
  process.env.CF_PAGES === "1" && process.env.CF_PAGES_BRANCH === "main";
const dir = process.env.KANJI_DATA_DIR;
const token = process.env.KANJI_DATA_TAKEN;

function fail(message: string): never {
  console.error(`fetch-questions: ${message}`);
  process.exit(1);
}

async function github(path: string, accept: string): Promise<Response> {
  return fetch(`https://api.github.com/repos/${repo}/${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "kanji-build",
    },
  });
}

/** GitHub から、使うファイルを読む */
async function readGitHub(): Promise<Map<string, string>> {
  const treePath = `git/trees/${encodeURIComponent(ref)}?recursive=1`;
  let res = await github(treePath, "application/vnd.github+json");
  if (res.status === 404 && !process.env.KANJI_DATA_REPO) {
    // まだ名前を変えていなければ、前の名前で取る
    console.warn(`fetch-questions: ${repo} がないので ${OLD_REPO} を読みます`);
    repo = OLD_REPO;
    res = await github(treePath, "application/vnd.github+json");
  }
  if (!res.ok)
    fail(
      `${repo}@${ref} のファイル一覧を取得できません（HTTP ${res.status}）。KANJI_DATA_TAKEN の権限と期限を確認してください`,
    );
  const tree = await res.json<{
    tree: { path: string; type: string }[];
  }>();
  const paths = tree.tree
    .filter((t) => t.type === "blob")
    .map((t) => t.path.normalize("NFC"))
    .filter(isDataPath);
  const files = new Map<string, string>();
  await Promise.all(
    paths.map(async (path) => {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      const r = await github(
        `contents/${encoded}?ref=${encodeURIComponent(ref)}`,
        "application/vnd.github.raw+json",
      );
      if (!r.ok)
        fail(`${repo} の ${path} を取得できません（HTTP ${r.status}）`);
      files.set(path, await r.text());
    }),
  );
  console.log(
    `fetch-questions: ${repo}@${ref} から ${files.size} 個のファイルを取得しました`,
  );
  return files;
}

async function source(): Promise<Map<string, string> | null> {
  if (dir) {
    if (!existsSync(dir)) fail(`${dir} がありません`);
    console.log(`fetch-questions: ${dir} を読みます`);
    return readDataDir(dir);
  }
  if (token) return readGitHub();
  if (isProduction)
    fail(
      "本番ビルドなのに KANJI_DATA_TAKEN がありません。Cloudflare Pages の変数とシークレットに設定してください",
    );
  if (OUTPUTS.every((f) => existsSync(join(OUT_DIR, f)))) {
    console.log(`fetch-questions: 既存の ${OUT_DIR}/ を使います`);
    return null;
  }
  console.log(
    "fetch-questions: 本物のデータがないので見本（example/）を使います",
  );
  return readDataDir("example");
}

const files = await source();
if (files) {
  const { questions, vocab, index, errors } = buildData(files);
  if (errors.length > 0) {
    console.error(`fetch-questions: 問題データに ${errors.length} 件のエラー`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "questions.json"), JSON.stringify(questions));
  writeFileSync(join(OUT_DIR, "vocab.json"), JSON.stringify(vocab));
  const { heads, sentences } = splitSentences(vocab);
  writeFileSync(join(OUT_DIR, "vocab-words.json"), JSON.stringify(heads));
  writeFileSync(
    join(OUT_DIR, "vocab-sentences.json"),
    JSON.stringify(sentences),
  );
  writeFileSync(join(OUT_DIR, "tests.json"), JSON.stringify(index));
  const nq = Object.values(questions).reduce(
    (n, r) => n + Object.keys(r).length,
    0,
  );
  console.log(
    `fetch-questions: 漢字 ${nq} 問（テスト ${index.kanji.length} 個）、英単語 ${vocab.length} 語（テスト ${index.coset.length} 個）`,
  );
}
