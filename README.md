# codex-prepush-review

Push 直前に Codex CLI のコードレビューを実行する Git hook サンプルです。

## 前提

- Node.js 20 以上
- Git
- Codex CLI

この環境では以下で Codex CLI を確認できます。

```sh
codex --version
codex login
```

`codex login` は未ログイン時だけ実行してください。ChatGPT/Codex 側のログインを使う構成で、OpenAI API キーは不要です。

## 全リポジトリ向けセットアップ

どの Git リポジトリで push してもレビューを走らせたい場合はこちらを使います。

```sh
npm install
npm run install-global-hook
```

これで Git のグローバル設定 `core.hooksPath` に `~/.git-hooks` が入り、全リポジトリ共通の `pre-push` hook が動きます。

既存リポジトリ固有の `pre-push` hook も使いたい場合は、対象リポジトリで `.git/hooks/pre-push.local` という名前に置いてください。グローバル hook が先にそれを実行します。

## このリポジトリだけで使う場合

```sh
npm install
npm run install-hook
```

これで `.git/hooks/pre-push` が作成されます。

## 使い方

通常どおり push します。

```sh
git push
```

hook は push 対象の差分を Codex にレビューさせ、結果を以下へ保存します。

```txt
.codex-review/pre-push-review.md
```

Codex の出力に `CODEX_REVIEW_BLOCK` が含まれる場合、push は停止します。

## 手動実行

```sh
npm run review
```

基準 ref を指定したい場合:

```sh
CODEX_REVIEW_BASE=origin/main npm run review
```

PowerShell:

```powershell
$env:CODEX_REVIEW_BASE = "origin/main"
npm run review
```

## テスト

```sh
npm test
```
