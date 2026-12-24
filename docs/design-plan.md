# kakitori 設計書

仕様（[spec.md](spec.md)）をどう作るか。コードのコメントの「設計計画書 4.2」「設計書 5.4」はここの章番号なので、番号は変えない。1つ1つのファイルの役目は、そのファイルの先頭のコメントに書く（ここには書かない）。

## 1. 方針

1. 画面とロジックを分ける。計算・集計・統合・出題の選び方は、画面にも保存先にも依存しない TypeScript にする。
2. 保存するのは生データ（解答記録と回の記録）だけ。統計・復習リストは毎回計算する。
3. 依存の向きは一方通行（4.1）。
4. 漢字と英単語は同じ作りにする。どの層も「共通」「`kanji/`」「`vocab/`」に分け、同じ役目のファイルは同じ名前にする。`kanji/` と `vocab/` は互いに読み込まない。
5. リファクタは機能追加と混ぜない（5章）。

## 2. 技術の選択

| 項目 | 選択と理由 |
| --- | --- |
| 言語・画面 | TypeScript（strict）、Vite、Svelte 5（runes。状態は `.svelte.ts` に出す） |
| ルーター | 自前のハッシュルーター（`state/router.svelte.ts`） |
| スタイル | Tailwind CSS v4。設定ファイルなし |
| IndexedDB | `idb` |
| 手書きの線 | `perfect-freehand` で輪郭だけ作る。入力・消しゴム・保存の形は自前 |
| 紙面と PDF | 紙面は SVG、PDF は canvas の画像を貼る（`domain/pdf.ts`）。panzoom 系と pdf-lib は使わない |
| 文字とアイコン | Noto Sans JP と Material Symbols を同梱し、ビルドのたびに `scripts/vite-assets.ts` が、サイトに出る文字だけに減らす |
| PWA | `vite-plugin-pwa`（Workbox） |
| テスト | Vitest＋`fake-indexeddb`、Playwright（iPad・iPhone・PC の大きさ） |
| 検査と整形 | `svelte-check`、ESLint（層の境界も守る。4.3）、Prettier、Nix は nixfmt |
| 環境 | npm、Node.js 22（`.nvmrc`）。手元用に `flake.nix`（flake-parts、treefmt、pre-commit） |

## 3. ファイル構成

```
functions/       ログイン（Pages Functions）。src/ とは互いに読み込まない
scripts/         ビルド: 問題データの取得と検査、文字とアイコンの縮小
example/         見本データ（kakitori-data と同じ並び）
public/data/     ビルドで作る問題データ（git に入れない）
src/domain/      純粋なロジックと型
src/handwriting/ 手書き（記録・描画・入力・切り出し）
src/storage/     IndexedDB と localStorage
src/state/       画面と保存・ロジックをつなぐ状態
src/screens/     画面（common/、kanji/、vocab/）
src/components/  共通の部品（stats/ 統計、layout/ 縦横の並び）
tests/unit/、tests/e2e/、tests/fixtures/
```

- 問題データは JavaScript に埋め込まず、実行時に `fetch` する（ログインで守れて、キャッシュを別に管理できる）。
- ログイン画面は `functions/lib/login-page.ts` が HTML を返す（ログイン前はアプリの JavaScript も読めない）。

## 4. モジュール構成

### 4.1 層

`screens / components → state → storage / handwriting → domain` の向きにだけ読み込む。

### 4.2 層ごとの決まり

#### domain

DOM・保存先・`Date.now()`・`Math.random()` を直接使わず、時刻と乱数は引数で受け取る。回の状態は `quiz-session.ts` で `answering → grading → confirmed` と進む。確定できるのは全問に○×が付いたときだけで、どこからでも破棄できる。

#### handwriting

- 操作の列（`strokes.ts`）は DOM を使わない純粋なデータ。描画（`renderer.ts`）と入力（`input.ts`）は分け、保存はしない。
- 座標が割合なので、**欄の縦横比は固定**（漢字は正方形、英単語は高さ = 幅 × 0.4、紙面は A4 縦）。

#### storage

- 漢字と英単語のデータベースは同じ形（`history-db.ts`）。ストアは `attempts`（`id`）、`sessions`（`id`）、`draft`（`"current"` の1件だけ）。
- 手書きは画の終わりから少し待って `draft` に保存する。
- 採点の確定は、**1つのトランザクションで**記録を足して `draft` を消す。
- `$state` のオブジェクト（Proxy）は IndexedDB に入らない。`$state.raw` か `$state.snapshot` を使う。
- localStorage は `local.ts` を通し、読めない・書けないときも動かす。

#### state

画面が使う窓口。手書きの回は `handwritten-quiz.svelte.ts` を漢字と英単語の `quiz` が継ぎ、選んで答える回は `vocab/study.svelte.ts`。新しい回は `launcher.svelte.ts` から始める（途中の回の破棄を聞く）。

#### screens / components

state を呼ぶだけにし、計算と保存を書かない。縦横の並びは `components/layout/` にまとめる。キー操作は画面を離れるときに外す。

#### functions

- `_middleware.ts` が Cookie を確かめる。だめなら、ページは `/login?next=…` へ転送、データは 401。
- Cookie は発行日時と期限に `AUTH_SECRET` で HMAC 署名したもの（`HttpOnly; Secure; SameSite=Lax`）。
- パスワードは長さに依存しない比較で照合し、違えば1秒待って返す。

#### PWA と Service Worker

- アプリ本体は事前にキャッシュし、フォントは使った分だけ残す。
- 問題データは、保存したものですぐ画面を出し、裏で新しいものを取る（`fetch-data.ts`）。解答中に入れかわらないように、反映とログイン切れの転送は、トップかホームにいるときだけ行う（`data-updates.ts`）。
- `/login`・`/logout`・`/data/` をページとしてキャッシュしない（転送の応答が残ると、オフラインで開けなくなる）。
- 新しい版はホームの「更新があります」を押したときに反映する。
- 起動を軽くする工夫: `index.html` が問題データを先に取り始める。トップとホーム以外の画面（`screens/rest.ts`）、英単語の例文、Service Worker の登録は、最初の画面のあと。最初に出る文字は小さいフォントに分ける（`vite-assets.ts` の `FIRST_SCREENS`。最初の画面の文言を別のファイルに移したら足す）。

### 4.3 境界の守り方

ESLint の `no-restricted-imports`（`eslint.config.js`）で、層の逆向きと、`kanji/` ⇔ `vocab/` の読み込みを止める。

テストは、壊れると困ること（記録・採点・復習・ログイン・出題の流れ）だけに書く。文言や見た目には書かない。

## 5. リファクタ

### 5.1 ルール

1. 振る舞いを変えない。先にテストがあり、前後で全部通ること。
2. 機能追加と同じコミット・PR に混ぜない。頭に `refactor:` を付ける。
3. 気づいたことはすぐ直さず [tech-debt.md](tech-debt.md) に書く。

### 5.2 始める目安

同じ処理が3か所に出た、1ファイルが300行を超えた、画面に計算が入った、依存の向きに例外を作りたくなった、時刻や乱数のせいでテストしにくい、名前が仕様書の言葉とずれた。

### 5.3 計算の速さ

解答記録1万件で、復習と統計を合わせて 0.2 秒以内を目安にする。超えたら差分での更新を考える。

### 5.4 tech-debt.md の書き方

`- [ ] 日付 何が問題か（いつ直すか）` の1行。直したら消す。見送ったことは理由と一緒に表に入れる。

### 5.5 データ形式を変えるとき

- IndexedDB: 版を上げ、古い版からの変換とそのテストを足す。
- 書き出しの JSON: `schemaVersion` を上げ、`backup-migrations.ts` に変換を足す。古いファイルをいつでも読めること。
- 問題データ: ID は変えない（仕様書 9.3）。検査は `scripts/validate-questions.ts`。

## 6. ブランチとコミット

ブランチ・PR・出す前の確認は [CONTRIBUTING.md](../CONTRIBUTING.md)。`develop` → `main` は merge commit（squash しない）。コミットの頭に `feat:`・`fix:`・`refactor:`・`test:`・`docs:`・`chore:` を付ける。
