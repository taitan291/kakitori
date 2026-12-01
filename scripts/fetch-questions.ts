/**
 * 問題データ（教材をもとにした非公開データ）を public/data/ に用意する。
 * 本物は非公開リポジトリ taitan291/kanji-study-dict にあり、このリポジトリには入れない。
 *
 *   - questions.json … 漢字の問題（見本: example.json、自作の129問）
 *   - vocab.json     … 英単語（見本: example-vocab.json、自作の30語。仕様書 13.2）
 *
 * 取ってくる先（ファイルごとに上から順に試す）:
 *   1. KANJI_DATA_DIR  … 手元に clone した kanji-study-dict のフォルダー
 *   2. KANJI_DATA_TAKEN … GitHub のトークン（kanji-study-dict の Contents を読めるもの）
 *   3. すでに public/data/ にある … そのまま使う（手元で一度取ったもの）
 *   4. どれもない … 見本データを使う
 *
 * Cloudflare Pages の本番ビルド（main）で本物が取れないときは、見本のまま公開しないよう失敗させる。
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT_DIR = "public/data";
const repo = process.env.KANJI_DATA_REPO ?? "taitan291/kanji-study-dict";
const ref = process.env.KANJI_DATA_REF ?? "main";
const isProduction =
  process.env.CF_PAGES === "1" && process.env.CF_PAGES_BRANCH === "main";
const dir = process.env.KANJI_DATA_DIR;
const token = process.env.KANJI_DATA_TAKEN;

const FILES = [
  {
    file: process.env.KANJI_DATA_PATH ?? "questions.json",
    out: "questions.json",
    sample: "example.json",
  },
  {
    file: process.env.KANJI_VOCAB_PATH ?? "vocab.json",
    out: "vocab.json",
    sample: "example-vocab.json",
  },
];

function fail(message: string): never {
  console.error(`fetch-questions: ${message}`);
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });

for (const { file, out: name, sample } of FILES) {
  const out = join(OUT_DIR, name);
  if (dir) {
    const src = join(dir, file);
    if (!existsSync(src)) fail(`${src} がありません`);
    copyFileSync(src, out);
    console.log(`fetch-questions: ${src} をコピーしました`);
  } else if (token) {
    const url = `https://api.github.com/repos/${repo}/contents/${file}?ref=${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.raw+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "kanji-build",
      },
    });
    if (res.ok) {
      writeFileSync(out, await res.text());
      console.log(`fetch-questions: ${repo}@${ref} の ${file} を取得しました`);
    } else if (res.status === 404 && !isProduction && name === "vocab.json") {
      // 英単語のデータがまだ無いリポジトリでも、本番以外は見本で動かす
      copyFileSync(sample, out);
      console.warn(
        `fetch-questions: ${repo}@${ref} に ${file} がないので見本データを使います`,
      );
    } else {
      fail(
        `${repo} の ${file} を取得できません（HTTP ${res.status}）。KANJI_DATA_TAKEN の権限と期限を確認してください`,
      );
    }
  } else if (isProduction) {
    fail(
      "本番ビルドなのに KANJI_DATA_TAKEN がありません。Cloudflare Pages の変数とシークレットに設定してください",
    );
  } else if (existsSync(out)) {
    console.log(`fetch-questions: 既存の ${out} を使います`);
  } else {
    copyFileSync(sample, out);
    console.log(
      `fetch-questions: 本物の ${name} がないので見本データを使います`,
    );
  }
}
