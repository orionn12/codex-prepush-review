#!/usr/bin/env node
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8"
  });
}

function shPath(path) {
  return path.replaceAll("\\", "/");
}

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");
const cliPath = shPath(join(projectRoot, "bin", "codex-prepush-review.js"));
const hooksDir = join(homedir(), ".git-hooks");
const hookPath = join(hooksDir, "pre-push");

mkdirSync(hooksDir, { recursive: true });

const hook = `#!/bin/sh
# Global pre-push hook installed by codex-prepush-review.
# To keep a repository-specific hook, place it at .git/hooks/pre-push.local.

tmp="\${TMPDIR:-/tmp}/codex-prepush-review-$$.refs"
cat > "$tmp"

git_dir="$(git rev-parse --git-dir 2>/dev/null)"
local_hook=""
if [ -n "$git_dir" ]; then
  local_hook="$git_dir/hooks/pre-push.local"
fi

if [ -n "$local_hook" ] && [ -x "$local_hook" ]; then
  "$local_hook" < "$tmp"
  local_status=$?
  if [ "$local_status" -ne 0 ]; then
    rm -f "$tmp"
    exit "$local_status"
  fi
fi

node "${cliPath}" < "$tmp"
status=$?
rm -f "$tmp"
exit "$status"
`;

writeFileSync(hookPath, hook, "utf8");
chmodSync(hookPath, 0o755);

const config = run("git", ["config", "--global", "core.hooksPath", shPath(hooksDir)]);
if (config.status !== 0) {
  console.error(config.stderr || config.stdout);
  process.exit(config.status || 1);
}

console.log(`Installed global pre-push hook: ${hookPath}`);
console.log(`Configured Git: core.hooksPath=${shPath(hooksDir)}`);
