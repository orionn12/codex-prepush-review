# codex-prepush-review

Runs `codex review` before `git push` and prints the review to command output.

This tool does not save review files. The intended workflow is:

```txt
User asks an agent to push
Agent runs git push
Git pre-push hook runs Codex review
Agent copies the CODEX PRE-PUSH REVIEW block into the UI chat
```

## Requirements

- Node.js 20 or newer
- Git
- Codex CLI

Check Codex CLI:

```sh
codex --version
codex login
```

`codex login` is only needed when Codex CLI is not already logged in. This uses the ChatGPT/Codex login flow; no OpenAI API key is required.

## Install For All Repositories

```sh
npm install
npm run install-global-hook
```

This sets Git's global `core.hooksPath` to `~/.git-hooks`, so the same `pre-push` hook runs for repositories on this machine.

If a repository also needs its own hook, place it at:

```txt
.git/hooks/pre-push.local
```

The global hook runs `pre-push.local` first, then runs Codex review.

## Output

On push, the hook prints a block like this:

```txt
===== CODEX PRE-PUSH REVIEW BEGIN =====
Repository: C:\path\to\repo
Branch: main
Base: origin/main

Changed files:
- src/app.js

Review:
完成度80%

この変更は src/app.js にユーザー入力の保存処理を追加するもののようです。
ただし、下記のリスクがあります。

1. 入力値の検証がありません
修正には、保存前に必須項目と文字数を検証してください。

2. 失敗時のテストがありません
修正には、保存失敗時のエラー表示をテストに追加してください。
===== CODEX PRE-PUSH REVIEW END =====
```

Agents should paste this whole block into the UI chat after they run `git push`.

The review text is requested in Japanese and should include a completion estimate,
the inferred purpose of the pushed change, concrete issues, and suggested fixes.

## Manual Run

```sh
npm run review
```

PowerShell with an explicit base:

```powershell
$env:CODEX_REVIEW_BASE = "HEAD~1"
npm run review
Remove-Item Env:CODEX_REVIEW_BASE
```

## Diagnostics

Successful reviews hide Codex CLI diagnostic logs by default. To show diagnostics:

```powershell
$env:CODEX_REVIEW_VERBOSE = "1"
git push
```

## Test

```sh
npm test
```
