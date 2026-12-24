# kakitori 設計書（設計・実装計画書）

最終更新: 2026-12-03
仕様: [spec.md](./spec.md)

この文書は、仕様書をどう作っているかをまとめたものです。**技術の選択、ファイル構成、モジュール構成、開発の進め方**を書きます。コードのコメントの「設計計画書 4.2」などは、この文書の章の番号を指します。

実装はフェーズ0〜9（ログイン → ロジック → 手書き → 出題〜採点 → 復習・統計 → データ管理 → PWA → 仕上げ）の順で作り、2026-11-17 に終わりました。そのあとの機能追加（英単語、定期テストごとのデータ、紙の小テストなど）とリファクタリングも、この文書の形に合わせてあります。フェーズごとの作業の記録は git の履歴と PR を見てください。

---

## 1. 設計の方針

1. **画面とロジックを分ける。** 復習の計算、統計の集計、JSONの統合、出題の選び方などは、画面（Svelte）にもブラウザの保存先にも依存しない「純粋なTypeScript」として書く。こうするとテストが書きやすく、あとで画面を作り直してもロジックはそのまま使える。
2. **保存するのは生データだけ。** 解答記録 `attempts` と回の記録 `sessions` だけを保存し、統計・復習リスト・苦手な漢字は毎回そこから計算する（仕様書 5.1、6.4）。集計結果のキャッシュは、遅くなったときに初めて考える（5.3）。
3. **依存の向きを一方通行にする。** 「画面 → 状態管理 → ロジック」「保存 → ロジックの型」の向きだけを許し、ロジックから画面や保存を呼ばない（第4章）。
4. **漢字と英単語は同じ作りにする。** どの層も「共通」「`kanji/`」「`vocab/`」に分け、同じ役目のファイルは同じ名前にする。両方で使う部品は `components/` と層の直下に置く（2026-12-02 ユーザー要望）。
5. **リファクタは「振る舞いを変えない変更」として別に行う。** 機能追加と混ぜない（第5章）。

---

## 2. 技術の選択

仕様書で決まっているもの: Vite＋Svelte、Tailwind CSS、flake.nix（flake-parts、treefmt、pre-commit フック）、Cloudflare Pages＋Pages Functions。

| 項目 | 選択 | 理由 |
| --- | --- | --- |
| 言語 | TypeScript（strict） | データ形式（解答記録、バックアップJSON）の取り違えを型で防ぐ |
| Svelte | Svelte 5（runes: `$state` / `$derived`） | 状態を `.svelte.ts` ファイルに切り出せる |
| 画面の切り替え | 自前の小さなハッシュルーター（`#/kanji`、`#/en/list` など。`state/router.svelte.ts`） | ルーターのライブラリは不要。ハッシュ方式なら Pages の設定もいらない |
| Tailwind | Tailwind CSS v4（`@tailwindcss/vite`） | 設定ファイルがほぼ不要。`portrait:` / `landscape:` も標準で使える |
| IndexedDB | `idb`（小さな薄いラッパー） | 生のIndexedDB APIはコールバックが多く書きにくいため |
| 手書きの線 | `perfect-freehand`（依存なし・小さい） | 筆圧や速さで太さが変わる線の輪郭を作る。入力の受け取り・消しゴム・保存の形式は自前のまま（2026-12-02 ユーザー決定） |
| 紙面と PDF | 紙面は SVG、PDF は canvas に描いた画像を自前で1ページずつ貼る（`domain/pdf.ts`） | 拡大縮小のライブラリ（panzoom 系）と pdf-lib は使わない。PDF の文字を選べるようにしたくなったときだけ pdf-lib を考える |
| 文字とアイコン | Noto Sans JP（`@fontsource-variable/noto-sans-jp`）、Material Symbols（`@material-symbols/svg-400`）を同梱。ビルドのときに小さくする（`scripts/vite-assets.ts`）: フォントは文字の範囲ごとの woff2 を、このサイトに出る文字（`src/` の文言・`public/data/` の問題データ・ASCII・かな・①〜⑳）だけに `subset-font` で減らし、アイコンの SVG は SVGO で小さくする | 端末によって字の形や紙面の位置が変わらないように。減らしても字の形・太さの軸・縦書きの字形は元のまま。問題データが変わると、ビルドのたびに作り直す |
| PWA | `vite-plugin-pwa`（Workbox） | マニフェストとService Workerを自動生成できる |
| 単体テスト | Vitest ＋ `fake-indexeddb` | Viteと設定を共有できる。IndexedDBもNode上で試せる |
| 画面のテスト | Playwright（手元とCIで実行。iPad・iPhone・PC の大きさ） | 出題〜採点の一連の流れを自動で確認する |
| 型チェック | `svelte-check` | `.svelte` ファイルの型も見る |
| 整形 | Prettier（`prettier-plugin-svelte`、`prettier-plugin-tailwindcss`）、Nixは nixfmt | Biome は Svelte 対応がまだ部分的なため Prettier にする |
| 静的チェック | ESLint（`eslint-plugin-svelte`） | 依存の向きのルール（第4.3）もここで機械的に守る |
| パッケージ管理 | npm | Cloudflare のビルド環境でそのまま `npm ci && npm run build` が通る |
| Node.js | 22（`.nvmrc` と flake で同じ版にそろえる） | Cloudflare のビルド環境と手元を一致させる |

---

## 3. ファイル構成

```
kakitori/                         ← GitHubリポジトリ（公開）
├── flake.nix、flake.lock         ← flake-parts。devShell、treefmt、pre-commit
├── .nvmrc                        ← Node.js の版（Cloudflareのビルド用）
├── package.json、package-lock.json
├── vite.config.ts                ← Svelte、Tailwind、PWA プラグイン、文字とアイコンを小さくするプラグイン、Vitest
├── svelte.config.js、tsconfig.json、tsconfig.node.json、eslint.config.js、.prettierrc
├── playwright.config.ts
├── index.html
├── README.md、CONTRIBUTING.md、LICENSE
│
├── docs/
│   ├── spec.md                   ← 仕様書（仕様の正）
│   ├── design-plan.md            ← この文書
│   ├── tech-debt.md              ← あとで直すことの一覧（第5.4）
│   └── cloudflare-setup.md       ← Cloudflare Pages の設定手順
│
├── example/                      ← 自作の見本データ（kakitori-data と同じ並び。仕様書 9.6）
│   ├── kanji/<テストID>/kanji.json
│   └── coset/coset.csv、<テストID>.json
│
├── public/
│   ├── data/                     ← ビルドで作る（git に入れない）。questions.json・vocab.json・vocab-words.json・vocab-sentences.json・tests.json。ログインで守る
│   ├── icons/                    ← PWA のアイコン
│   ├── _headers                  ← sw.js・index.html などをキャッシュさせない
│   └── robots.txt                ← 全部拒否
│
├── functions/                    ← Cloudflare Pages Functions（ログイン）
│   ├── _middleware.ts            ← 全リクエストの Cookie を確認、なければ /login へ
│   ├── login.ts                  ← GET: ログイン画面のHTML / POST: 照合して Cookie を発行
│   ├── logout.ts                 ← Cookie を消して /login へ
│   └── lib/
│       ├── env.ts                ← 環境変数の型と、そろっているかの確認
│       ├── session-cookie.ts     ← 署名付きCookieの作成と検証（HMAC-SHA256）
│       └── login-page.ts         ← ログイン画面のHTML文字列（SPAとは独立）
│
├── scripts/
│   ├── fetch-questions.ts        ← kakitori-data（または見本）から public/data/ のデータを作る
│   ├── vite-assets.ts            ← フォントを使う文字だけに減らし、アイコンの SVG を SVGO で小さくする（Vite のプラグイン）
│   ├── validate-questions.ts     ← 問題データの検査（ビルドで実行）
│   ├── lib/data-layout.ts        ← kanji/・coset/ の並びの読み方（上の2つで共通）
│   ├── lib/strip-comments.ts     ← ソースからコメントを除く（vite-assets.ts が使う）
│   ├── lib/unicode-range.ts      ← CSS の unicode-range の読み書き（vite-assets.ts が使う）
│   └── types/subset-font.d.ts    ← subset-font の型
│
├── src/
│   ├── main.ts                   ← 起動。App.svelte を表示し、Service Worker を登録
│   ├── app.css                   ← Tailwind の読み込みと共通の色・文字の大きさ
│   ├── App.svelte                ← ルーターで画面を切り替える。起動時の読み込み、途中の回の破棄の確認
│   │
│   ├── domain/                   ← 純粋なロジック（画面・保存先に依存しない）
│   │   ├── types.ts              ← Question、Attempt、Session、RangeSpec などの型
│   │   ├── quiz-session.ts       ← 手書きの回の状態遷移（解答中 → 採点中 → 確定。漢字・英単語で共通）
│   │   ├── review.ts             ← 解答記録から復習リストと連続正解を計算（共通）
│   │   ├── tally.ts              ← 正答率・問題ごとの集計・苦手の並べ方（共通）
│   │   ├── picker.ts、random.ts  ← 範囲からランダムに選んで並べる、優先する問題（乱数は外から渡す）
│   │   ├── tests.ts              ← 定期テストのIDと名前（仕様書 9.6）
│   │   ├── backup.ts、backup-migrations.ts ← バックアップJSONの作成・検査・統合、版の変換
│   │   ├── pdf.ts                ← 画像を1ページずつ貼った PDF を作る
│   │   ├── config.ts、time.ts、format.ts、guards.ts
│   │   ├── kanji/                ← 漢字だけ: questions（データと ID "49-1"）、furu、range（出題範囲）、stats、kanji-list、practice
│   │   └── vocab/                ← 英単語だけ: words、modes、records、stats、paper（テストの問題）、sheet（紙面の配置）
│   │
│   ├── handwriting/              ← 手書き（キャンバスのエンジン部分）
│   │   ├── strokes.ts            ← ストロークと操作（ペン、消しゴム、全部消す）のデータ、1つ戻す・やり直す
│   │   ├── renderer.ts           ← ストロークを canvas に描く（perfect-freehand の輪郭、大きさに合わせて拡大縮小）
│   │   ├── input.ts              ← Pointer Events を受け、ペンのみ設定や誤操作防止、紙面の移動を処理
│   │   ├── guides.ts             ← 英語ノートの4本線
│   │   ├── crop.ts               ← 紙面の手書きを答えの場所で切り出す（採点用）
│   │   └── HandwritingCanvas.svelte、InkView.svelte、SheetInk.svelte（紙面に重ねる手書きの層）
│   │
│   ├── storage/                  ← ブラウザの保存先（IndexedDB と localStorage）
│   │   ├── local.ts              ← localStorage の読み書き（保存できなくても動かす）
│   │   ├── history-db.ts         ← 記録の IndexedDB（漢字・英単語で共通の読み書き）
│   │   ├── draft.ts              ← 採点前の回の形と検査（共通）
│   │   ├── settings.ts           ← 端末の設定（ペンの太さ・ペンのみ＝共通、漢字の最後の出題範囲など）
│   │   ├── meta.ts、persist.ts   ← 最後に書き出した日時、navigator.storage.persist()
│   │   ├── kanji/                ← IndexedDB kanji-study: db
│   │   └── vocab/                ← IndexedDB kanji-study-vocab: db、draft（採点前の回の形と検査）
│   │
│   ├── state/                    ← 画面と保存・ロジックをつなぐ状態（Svelte の runes）
│   │   ├── router.svelte.ts      ← ハッシュルーター
│   │   ├── handwritten-quiz.svelte.ts ← 手書きの回の共通部分（自動保存・中断・再開・破棄・採点・確定）
│   │   ├── launcher.svelte.ts    ← 新しい回を始める窓口（途中の回の破棄を聞く。漢字・英単語で共通）
│   │   ├── settings.svelte.ts、fetch-data.ts、test-index.ts、export.ts、download.ts、pwa.svelte.ts、ids.ts
│   │   ├── ink-editor.svelte.ts  ← 手書きの道具と、1つ戻す・やり直す・全部消す（書く画面で共通）
│   │   ├── speech.ts             ← 英語の読み上げ（Web Speech API。en-US の声を選ぶ）
│   │   ├── kanji/                ← questions、history、quiz（kanjiQuiz）、practice-plan
│   │   └── vocab/                ← words、history、settings、quiz（vocabQuiz）、study（手書き以外の回）、result
│   │
│   ├── screens/                  ← 画面。同じ役目の画面は漢字・英単語で同じファイル名
│   │   ├── common/               ← TopScreen、SettingsScreen（＋ImportDialog・ClearDialog）、TrialScreen
│   │   ├── kanji/                ← HomeScreen、SetupScreen、ReviewScreen、PracticeScreen、AnswerScreen、
│   │   │                            GradingScreen、ResultScreen、ListScreen、StatsScreen ＋ 漢字だけの部品
│   │   └── vocab/                ← HomeScreen、StudyScreen、AnswerScreen、SheetScreen（紙の小テスト）、
│   │                                GradingScreen、ResultScreen、ListScreen、StatsScreen ＋ 英単語だけの部品
│   │                                （start.ts: 回の始め方、sheet-make.ts・sheet-render.ts・
│   │                                sheet-download.svelte.ts: 紙面を作る・描く・PDF にする）
│   │
│   └── components/               ← 漢字・英単語で共通の部品
│       ├── ScreenHeader.svelte   ← 見出し（戻る・題・設定）
│       ├── PendingBanner.svelte、UpdateBanner.svelte ← 途中の回の再開 / 破棄、新しい版の案内
│       ├── GradingFrame.svelte   ← 自己採点の枠（○×の一覧・前へ/次へ・○×・確定）
│       ├── QuizDialogs.svelte    ← 解く画面の「書いていない問題があります」「中断しますか？」
│       ├── TabBar.svelte、LoadGate.svelte、Dialog.svelte、CountPicker.svelte、ToolBar.svelte、Icon.svelte
│       ├── SpeakButton.svelte    ← 読み上げのボタン（🔊）
│       ├── buttons.ts、keys.ts   ← ボタンとカードの見た目、キー操作の共通の判定
│       └── layout/               ← 縦横で並びを変える枠（解答・採点）
│
├── tests/
│   ├── unit/                     ← domain、handwriting、storage、functions の単体テスト
│   ├── fixtures/                 ← テスト用の小さな問題データ
│   └── e2e/                      ← Playwright（iPad・iPhone・PC の画面サイズで実行）
│
└── .github/workflows/ci.yml      ← 整形確認、ESLint、型チェック、単体テスト、ビルド、E2E
```

### 3.1 構成についての補足

- **問題データは `public/data/` に置き、実行時に `fetch` する。** JavaScriptに埋め込まない理由は、問題を足したときにアプリ本体を作り直さずに済むことと、Service Worker で別にキャッシュの更新を管理しやすいことです。ミドルウェアで守られます。データはビルドのときに非公開の `kakitori-data` から取ってきます（取ってくる順番は `scripts/fetch-questions.ts` の先頭）。
- **英単語のデータと記録は、英単語の画面を開いたときに読み込む**（漢字だけ使うときは読まない）。英単語の記録は、JSONの書き出しのため起動時にも読む。
- **ログイン画面は SPA の外に置く。** ログイン前はアプリ本体のJavaScriptも守られていて読み込めないため、`functions/lib/login-page.ts` が小さなHTMLを直接返します。
- **仕様書と設計書はリポジトリの `docs/` が正。** コードと同じ PR で更新します。

---

## 4. モジュール構成

### 4.1 層の分け方

```
 screens / components   （見た目と操作）
          │
          ▼
        state            （画面の状態、保存の呼び出し）
       │      │
       ▼      ▼
   storage   handwriting
       │      │
       ▼      ▼
        domain           （純粋なロジックと型）
```

`functions/`（ログイン）はブラウザ側のコードと完全に独立していて、お互いに読み込みません。

### 4.2 各モジュールの責任と境界

#### domain（純粋なロジック）

DOM、IndexedDB、localStorage、`Date.now()`、`Math.random()` を直接使いません。時刻や乱数は引数で受け取ります。こうすると、テストで結果を固定できます。

| モジュール | 責任 | 入力 → 出力の例 | 持たないもの |
| --- | --- | --- | --- |
| `types.ts` | 全体で使うデータの型 | `Question`、`Attempt`、`Session`、`QuestionId = "49-1"` 形式 | ロジック |
| `kanji/questions.ts` | 問題データを読み、検査し、平らな一覧にする | 生JSON → `Question[]`（ID付き）／エラー一覧 | 取得（fetch）処理 |
| `kanji/furu.ts` | 例文を太字の位置で分ける | `("ガッコウへ通う。", "ガッコウ")` → `{before:"", bold:"ガッコウ", after:"へ通う。"}` | 表示 |
| `kanji/range.ts` | 出題範囲の表現と、範囲に入る問題の計算。前回の範囲の復元 | 範囲の組み合わせ → `QuestionId[]`（重複なし） | 画面の選択UI |
| `picker.ts` | ランダムに選んで並べる。出し方の優先（間違えた問題・まだ解いていない問題）、復習時の優先順位付け | `(候補, 問題数, 乱数)` → 出題順の `QuestionId[]` | 乱数の生成 |
| `quiz-session.ts` | 1回の出題の状態遷移 | `start → answer(i) → grade(i, ○×) → confirm()` → 確定した `Attempt[]` と `Session` | 手書きのデータ本体、保存 |
| `review.ts` | 復習リストの計算（仕様書 6.1） | `Attempt[]` → `Map<QuestionId, {streak, wrongCount}>`（卒業した問題は含まない） | 保存された状態 |
| `kanji/stats.ts`、`vocab/stats.ts` | 漢字ごと・回ごと・全体の集計、苦手な漢字、統計の行と、大カテゴリ（テスト）・小カテゴリ（第n回・小テスト）の区切り（英単語はモードごとも）。共通の計算は `tally.ts`、「覚えた／復習中／まだ」と夜ごとは `progress.ts` | `(Attempt[], Question[], 設定)` → 集計結果 | 表やグラフの描画 |
| `backup.ts` | 書き出し用JSONの作成（漢字・英単語で別のファイル）、読み込んだJSONの検査、統合 | `(今の記録, 読み込んだJSON)` → `{merged, added, duplicated}` | ファイルの保存・選択 |
| `backup-migrations.ts` | 古い `schemaVersion` を新しい形に変換 | v1 → v2 … | — |
| `config.ts` | 調整できる値の初期値（仕様書 12章） | 定数 | 利用者が変えた値（それは storage/settings） |
| `tests.ts` | 定期テストのID（`2026-2-2E`）を読み、名前（「2026年 2年 後期期末」）にする | ID → `{year, grade, term}` | テストの一覧の取得 |
| `vocab/words.ts` | 英単語のデータの検査、例文の空欄、4択の選択肢、キーボードの答えの比べ方 | `Word[]` → 問題 | — |
| `vocab/modes.ts` | モードの名前・分類（小テスト・テスト・練習）・説明 | — | — |
| `vocab/paper.ts`、`vocab/sheet.ts` | 小テスト形式の10問（A 3・B 3・C 4）と語群、紙面の文字と答えの場所の配置 | `(単語, 乱数)` → 問題、`(問題, 文字の幅の測り方)` → 紙面 | 描画（それは screens/vocab/sheet-render.ts） |
| `pdf.ts` | JPEG の画像を1ページずつ貼った PDF のバイト列を作る | 画像 → `Uint8Array` | 画像を描くこと |

**`quiz-session.ts` の状態**:

```
 setup ──start──▶ answering ──finish──▶ grading ──confirm──▶ confirmed
                     ▲  │                  │
                     └──┘ 前へ/次へ         └─ ○×の付け直し
 （どの状態からも discard で破棄 → 統計に記録しない）
```

- `finish` は未記入の問題があれば、その番号を返す（確認は画面が出す）。
- `confirm` は全問に○×が付いているときだけ成功する。

#### handwriting（手書き）

| モジュール | 責任 | 境界 |
| --- | --- | --- |
| `strokes.ts` | 操作の列（`pen` / `eraser` / `clear`）を持ち、追加と「1つ戻す」「やり直す」を行う。座標はキャンバスの幅に対する割合。ペンの点には筆圧 `p` を持つ（前の記録は筆圧なし） | DOMを使わない純粋なデータ。単体テストの対象 |
| `renderer.ts` | 操作の列を、指定の大きさの canvas に描き直す。ペンは perfect-freehand の輪郭を塗る。消しゴムは `destination-out` で重ねる。端末の画素密度（`devicePixelRatio`）に合わせる | 入力は受けない。採点画面の小さな表示にも同じものを使う |
| `input.ts` | Pointer Events を受けて点を集め、1画ごとに `strokes` に渡す。「ペンのみ」設定のときは `pointerType === "pen"` 以外を無視。スクロール・拡大・長押しを止める。紙面では2本指（と「移動」の道具）で動かす | 保存はしない（画の終わりを知らせるだけ） |
| `guides.ts` | 英語ノートの4本線を CSS の背景として描く | 手書きのデータには入らない |
| `crop.ts` | 紙面の手書きのうち、答えの場所にかかる線を切り出す。採点で見せる範囲（余白・はみ出した字に合わせた広げ方。仕様書 13.4.1） | 描画はしない |
| `HandwritingCanvas.svelte` | 上を組み合わせた部品。大きさが変わったら描き直す | 道具ボタンは持たない（`ToolBar.svelte` が外から操作する） |
| `SheetInk.svelte` | 紙面（SVG）の上に重ねる手書きの層。拡大縮小の途中は今の絵を引き伸ばし、止まってから描き直す。画素数が多くなりすぎないように画素密度を抑える | 紙面の文字は描かない |

**キャンバスの縦横比は固定する。** 座標を割合で記録するため、縦横比が変わると字がゆがみます。漢字は正方形、英単語の1問ずつの欄は横長（高さ = 幅 × 0.4）、紙の小テストは A4 縦です。空いている場所に収まる最大の大きさで置きます。

#### storage（保存先）

| モジュール | 責任 |
| --- | --- |
| `history-db.ts` | 記録の IndexedDB（漢字・英単語で同じ形）。版とストアの定義、`attempts`・`sessions` の追加・全件読み込み・全削除、採点の確定、未完了の回（1件だけ）の保存・読み込み・削除。版を上げるときの変換もここに集める |
| `kanji/db.ts`、`vocab/db.ts` | 上を使った、漢字（`kanji-study`）と英単語（`kanji-study-vocab`）のデータベース |
| `draft.ts`、`vocab/draft.ts` | 未完了の回の形と、読んだときの検査。英単語は答え方・打った答え・問題の形・語群・紙面も持つ（仕様書 13.4） |
| `local.ts` | localStorage の読み書き。読めない・保存できないときも例外を出さずに動かす |
| `settings.ts` | 端末の設定。読めない・壊れているときは初期値に戻す |
| `meta.ts` | 最後にJSONを書き出した日時（漢字・英単語で別） |
| `persist.ts` | `navigator.storage.persist()` の依頼と、許可されたかの確認 |

**IndexedDB のストア**（漢字・英単語とも同じ3つ）

| ストア | キー | 中身 |
| --- | --- | --- |
| `attempts` | `id`（UUID） | 仕様書 5.2 の解答記録。`questionId` と `answeredAt` に索引 |
| `sessions` | `id`（UUID） | 回の開始日時、モード、問題数、出題範囲 |
| `draft` | 固定キー `"current"` | 未完了の回: 出題順、今の番号、各問題の手書き操作の列、付けた○× |

- 手書きは「1画書き終わるごと」に、少し待ってから（0.5秒程度）まとめて `draft` に保存します。
- 採点の確定は、**1つのトランザクションで** `attempts` と `sessions` に追加し、`draft` を消します。途中で失敗しても「記録だけ残って手書きも残る」「記録が消える」といった中途半端な状態になりません。

#### state（状態）

画面から呼ばれる窓口です。保存先とロジックを組み合わせます。

| モジュール | 責任 |
| --- | --- |
| `kanji/questions.svelte.ts`、`vocab/words.svelte.ts` | 問題データを取得して検査し、保持する。選んだテスト（漢字）・範囲（英単語）の問題を出す。取得できないとき（オフライン初回など）の表示用の状態も持つ |
| `kanji/history.svelte.ts`、`vocab/history.svelte.ts` | 解答記録を読み込んで保持し、`review` と `stats` の結果を派生値として出す。確定・統合・クリアのあとに更新 |
| `handwritten-quiz.svelte.ts`（`kanji/quiz`・`vocab/quiz` が継ぐ） | `quiz-session` の状態を持ち、手書きの自動保存と、起動時の再開・破棄を扱う |
| `vocab/study.svelte.ts` | 4択とフラッシュカードの回。1問答えるたびに記録する |
| `launcher.svelte.ts` | 新しい回を始める。途中の回があれば破棄してよいかを聞く |
| `fetch-data.ts`、`test-index.ts` | `/data/` の読み込み（保存したものを先に返し、裏で新しくする。ログイン切れの 401 ならログイン画面へ）、テストの一覧 |
| `data-updates.ts` | あとから届いた新しい問題データを、トップかホームに戻るまで待って反映する |
| `export.ts` | JSONの書き出し（共有シートかダウンロード） |
| `router.svelte.ts` | `location.hash` と今の画面を対応させる |

#### screens / components（画面）

- 画面は state を呼ぶだけで、IndexedDB や計算の細かいところを知らない。
- 縦横で並びを変える処理は `components/layout/` の枠にまとめ、各画面に Tailwind の `portrait:` / `landscape:` を散らばらせない。
- キーボード操作（次の問題、1つ戻すなど）は解答画面と採点画面がそれぞれ登録し、画面を離れるときに外す。

#### functions（ログイン）

| ファイル | 責任 |
| --- | --- |
| `_middleware.ts` | `/login` 以外の全リクエストで Cookie を検証。無効なら、ページへのアクセスは `/login?next=…` へ転送、`/data/` などのデータ取得は 401 を返す |
| `login.ts` | GET: ログイン画面を返す。POST: パスワードを `AUTH_PASSWORD` と照合（ユーザー名はない）（長さに依存しない比較）。合えば Cookie を発行して元のページへ |
| `logout.ts` | Cookie を消す |
| `lib/env.ts` | 環境変数の型。2つそろっていなければ誰も入れない |
| `lib/session-cookie.ts` | Cookie の中身は「発行日時＋有効期限」に `AUTH_SECRET` でHMAC署名したもの。`HttpOnly; Secure; SameSite=Lax; Max-Age=1年` |

- 環境変数（Cloudflare のシークレット）: `AUTH_PASSWORD`、`AUTH_SECRET`。`AUTH_SECRET` を変えると、全端末のログインが一度に無効になります（端末をなくしたときの対策）。
- 間違ったパスワードには1秒ほど待ってから返す（総当たり対策の簡単なもの）。

#### PWA と Service Worker

- `vite-plugin-pwa` でアプリ本体（HTML、JS、CSS、アイコン）を事前にキャッシュする。
- 問題データ（`questions.json`・`vocab-words.json`・`vocab-sentences.json`・`tests.json`）は、取れるたびに Service Worker がキャッシュを新しくする。画面は**前に保存したものですぐ出し、裏で新しいものを取って、変わっていれば反映する**（`fetch-data.ts`、2026-12-22〜。電波の悪い所で起動が待たされないように）。問題が解答の途中で入れかわらないように、反映はトップかホームにいるときだけ行い、ほかの画面では戻るまで待つ。ログイン切れでログイン画面へ移るのも同じ。同梱のフォントは使った分だけキャッシュする（フォントはビルドでこのサイトに出る文字だけに減らしてあり、問題データが変わるとファイル名も変わる）。
- **`/login`・`/logout`・`/data/` はページとして扱わない**（`navigateFallbackDenylist` に入れる）。ログイン画面への転送の応答をキャッシュしてしまうと、オフラインで開けなくなるためです。
- 初回の起動を軽くするため（2026-12-22 ユーザー要望）、次のようにしている。
  - `index.html` が、開いた画面の問題データをプログラムの読み込みと同時に取り始める。
  - トップとホーム以外の画面（`screens/rest.ts`）は別のファイルに分け、最初の画面を出したあとで読む。
  - 英単語の例文は `vocab-sentences.json` に分け、英単語のホームを出したあとで読む。例文を使う画面は、届くまで「読み込み中…」を出す。
  - 起動してすぐ出る文字は、小さいフォントのファイル（`first-…`）に分ける（`vite-assets.ts` の `FIRST_SCREENS`）。
  - Service Worker の登録（事前キャッシュ）は、最初の画面を出したあとで行う。
- 新しい版が出たら、出題中は更新せず、ホーム画面に「更新があります」と出して押したら再読み込みする。

### 4.3 境界の守り方

- ESLint の `no-restricted-imports`（`eslint.config.js`）で、`domain/` から `storage/`・`state/`・`screens/`・`svelte` を読み込めないようにする。`storage/` から `screens/` も同様。
- `domain/` と `handwriting/` の計算は単体テストで確かめる（画面は E2E で確認）。壊れると困ること（記録・採点・復習・ログイン・出題の流れ）に絞り、文言や見た目、ほかのテストで通る所には書かない。

---

## 5. リファクタの進め方

### 5.1 基本のルール

1. **リファクタは振る舞いを変えない。** 先にテストがあること、リファクタ前後でテストが全部通ることを条件にする。
2. **機能追加とリファクタを同じコミット・同じPRに混ぜない。** コミットの頭に `refactor:` を付ける。差分を見たときに「何も変わっていないはず」と確認しやすくするため。
3. **気づいたことはすぐ直さずに `docs/tech-debt.md` に書く。** 今の作業を止めずに済み、あとでまとめて判断できる。
4. 保存の形式（IndexedDB・localStorage・JSON の書き出し）は変えない。変えるときは 5.5 の手順にする。

### 5.2 リファクタを始める目安

次のどれかに当てはまったら、リファクタの対象にします。

| 目安 | 例 |
| --- | --- |
| 同じ処理が3か所に出てきた | 問題IDの分解、日付の表示、○×の色付け |
| 1ファイルが300行を超えた、または画面の部品に計算が入り込んだ | `GradingScreen.svelte` の中で正答率を計算している |
| 依存の向きのルールに例外を作りたくなった | ロジックから設定を直接読みたくなった → 引数で渡す形に直す |
| テストが書きにくい | 時刻や乱数を直接使っている → 引数にする |
| 名前が仕様書の言葉とずれた | 仕様書が「回」なのにコードが `round` と `session` で混ざる |

### 5.3 計算の速さの目安

統計・復習は生データから毎回計算する（1.2）。解答記録1万件で、復習と統計を合わせて 0.2 秒以内を目安にする。遅いと感じたら、確定ごとに差分で更新する形を考える。

### 5.4 tech-debt.md の書き方

```
- [ ] 2026-12-01 GradingCard と AnswerScreen で例文の表示が重複（目安: 3か所目で直す）
- [x] 2026-12-05 問題IDの分解を questions.ts に集約（refactor PR #12）
```

直し終わった項目は、次に一覧を整理するときに消す（記録は git の履歴に残る）。

### 5.5 データ形式を変えるとき

保存しているデータの形を変えるのは、ふつうのリファクタより影響が大きいので、別の手順にします。

- IndexedDB の形を変える: `db.ts` の版を上げ、古い版からの変換を書き、変換のテストを足す。
- バックアップJSONの形を変える: `schemaVersion` を上げ、`backup-migrations.ts` に変換を足す。古い形のファイルをいつでも読み込めることをテストで確認する。
- 問題データ: IDは変えない（仕様書 9.3）。`scripts/validate-questions.ts` でIDの重複、回の番号がテストをまたいで重ならないこと、`yomi` が `furu` にちょうど1回出ることなどを検査する。

---

## 6. ブランチと確かめ方

- `main` へのpushで本番（`kakitori.taitan.uk`）にデプロイされる。作業は `develop` から切ったブランチで行い、`develop` 向けの PR でマージする。`main` へは、まとめて `develop` → `main` の PR を merge commit で入れる（squash しない）。詳しくは [CONTRIBUTING.md](../CONTRIBUTING.md)。
- PR ごとに Cloudflare Pages のプレビューURLができる（ログインもかかる）ので、マージ前に iPad で確認できる。
- コミットメッセージは `feat:`、`fix:`、`refactor:`、`test:`、`docs:`、`chore:` で始める。
- CI（GitHub Actions）で、整形確認・ESLint・型チェック・単体テスト・ビルド・E2E（iPad・iPhone・PC）を通す。
- 動きを変えたら、同じ PR で `docs/spec.md`（と必要ならこの文書）を直す。
