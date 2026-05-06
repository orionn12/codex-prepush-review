#!/usr/bin/env node
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8"
  });
}

const gitDir = run("git", ["rev-parse", "--git-dir"]);
if (gitDir.status !== 0) {
  console.error("install-hook must be run inside a Git repository.");
  process.exit(1);
}

const hookPath = join(gitDir.stdout.trim(), "hooks", "pre-push");
const hook = `#!/bin/sh
# Installed by codex-prepush-review.
node bin/codex-prepush-review.js
`;

writeFileSync(hookPath, hook, "utf8");
chmodSync(hookPath, 0o755);
console.log(`Installed pre-push hook: ${hookPath}`);
