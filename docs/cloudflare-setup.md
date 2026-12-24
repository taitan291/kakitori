# Cloudflare Pages の設定手順（本人が行う作業）

## 1. Pages プロジェクトを作る

1. ダッシュボード → **Workers & Pages** → **作成** → **Pages** タブ（または画面下の「Pages を使いたい場合はこちら」）→ **既存の Git リポジトリをインポート** → `taitan291/kakitori`
2. ビルドの設定: プリセットなし、ビルドコマンド `npm run build`、出力 `dist`、本番ブランチ `main`。Node.js は `.nvmrc` が使われる。

「デプロイコマンド」の欄（`npx wrangler deploy`）がある画面は **Workers** のものなので、**Back** で戻る。

## 2. シークレット

**設定** → **変数とシークレット** で、**本番とプレビューの両方**に「暗号化」で入れる。変えたあとは再デプロイ（**デプロイ** → 最新のもの → **再試行**）で反映される。

| 名前 | 値 |
| --- | --- |
| `AUTH_PASSWORD` | ログインのパスワード |
| `AUTH_SECRET` | Cookie の署名用の文字列（`openssl rand -base64 32`）。変えると全端末のログインが切れる（端末をなくしたとき） |
| `KANJI_DATA_TAKEN` | 問題データを読む GitHub トークン（2.1）。綴りはこのまま |

### 2.1 問題データ用のトークン

GitHub → Settings → Developer settings → **Fine-grained tokens** → **Generate new token**。対象は `taitan291/kakitori-data` だけ、権限は **Contents: Read-only** だけ。期限が切れると本番ビルドが失敗するので、作り直して入れ替える。

### 2.2 Deploy Hook（問題を足したら自動で作り直す）

1. Pages の **設定** → **ビルド** → **デプロイフック** → **追加**（ブランチは `main`）
2. その URL を、GitHub の `taitan291/kakitori-data` → Settings → Secrets and variables → Actions に `CF_DEPLOY_HOOK_URL` で入れる

## 3. 独自ドメイン

**カスタムドメイン** → `kakitori.taitan.uk`。`taitan.uk` の DNS が Cloudflare にあれば CNAME は自動で作られる。

## 4. 確認

- https://kakitori.taitan.uk/ も `*.pages.dev` も、ログイン画面に転送される
- `/data/questions.json` をログインなしで開くと 401
- ビルドのログに「kakitori-data@main から ◯ 個のファイルを取得しました」と出る（「見本」ではない）
