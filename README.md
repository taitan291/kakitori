# kakitori

漢字の書き取りと英単語を、手書きで練習するための個人用 Web サイトです（https://kakitori.taitan.uk 、ログインが必要）。

- **漢字**: 例文の太字の読みを見て手書きし、正しい漢字と見比べて自己採点します。
- **英単語**: 紙と同じ形の小テスト、4択のテスト、カードなどの練習があります。
- 間違えた問題の復習と、苦手がわかる統計があります。
- 記録はその端末のブラウザにだけ保存します。別の端末へは JSON で引き継げます。

iPad / iPhone では、記録が消えないように Safari の「ホーム画面に追加」から開いてください。

## 開発

Vite + Svelte 5 + Tailwind CSS の静的サイトです。Node.js 22 が必要です（Nix があれば `nix develop` で入ります）。

```sh
npm ci
npm run dev      # http://localhost:5173
```

| コマンド                         | 内容                       |
| -------------------------------- | -------------------------- |
| `npm run build`                  | 本番用のビルド（`dist/`）  |
| `npm test`                       | 単体テスト                 |
| `npm run test:e2e`               | 画面のテスト（Playwright） |
| `npm run lint` / `npm run check` | ESLint / 型チェック        |
| `npm run format`                 | 整形                       |

ログインも含めて試すときは、`.dev.vars.example` を `.dev.vars` に写して `npm run pages:dev` を動かします。

## 問題データ

問題は教材をもとにしているため、非公開の `taitan291/kakitori-data` に置いています。このリポジトリだけなら、自作の見本データ [`example/`](example) で動きます。

本物のデータで動かすときは、`kakitori-data` を隣に clone して次のようにします。

```sh
KANJI_DATA_DIR=../kakitori-data npm run dev
```

## デプロイ

`main` に push すると、Cloudflare Pages が本番に反映します。ふだんの変更は `develop` 向けの PR で進めます。

## 文書

- [仕様書](docs/spec.md)（問題データの形式は9章）、[英単語の仕様書](docs/spec-vocab.md)（13章）
- [設計書](docs/design-plan.md)
- [Cloudflare Pages の設定](docs/cloudflare-setup.md)（パスワードの変更も）
- [あとで直すこと](docs/tech-debt.md)
- [コントリビュートのしかた](CONTRIBUTING.md)

## ライセンス

コードと文書は [MIT ライセンス](LICENSE) です。問題データは対象外です。

同梱しているもの:

- [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP): SIL Open Font License 1.1
- [Material Symbols](https://github.com/google/material-design-icons): Apache License 2.0
- 発音記号（[ipa-dict](https://github.com/open-dict-data/ipa-dict) をもとに作成）: MIT License, Copyright (c) 2016 dohliam
- そのほかの npm パッケージ: それぞれのライセンス
