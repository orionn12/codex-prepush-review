import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  buildReviewPrompt,
  chooseBase,
  formatReviewBlock,
  parsePrePushStdin
} from "../bin/codex-prepush-review.js";

const projectRoot = resolve(import.meta.dirname, "..");
const cliPath = join(projectRoot, "bin", "codex-prepush-review.js");

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), "codex-prepush-review-"));
  git(dir, ["init"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test User"]);
  writeFileSync(join(dir, "README.md"), "# Test\n", "utf8");
  git(dir, ["add", "README.md"]);
  git(dir, ["commit", "-m", "initial"]);
  return dir;
}

test("parsePrePushStdin reads Git pre-push ref lines", () => {
  const refs = parsePrePushStdin("refs/heads/main abc refs/heads/main def\n");
  assert.deepEqual(refs, [{
    localRef: "refs/heads/main",
    localSha: "abc",
    remoteRef: "refs/heads/main",
    remoteSha: "def"
  }]);
});

test("formatReviewBlock creates a UI-friendly full review block", () => {
  const block = formatReviewBlock({
    repoRoot: "C:\\repo",
    branch: "main",
    base: "origin/main",
    head: "abc123",
    prePushRefs: [{
      localRef: "refs/heads/main",
      localSha: "abc123",
      remoteRef: "refs/heads/main",
      remoteSha: "def456"
    }],
    changedFiles: ["src/app.js"],
    reviewOutput: "No issues found."
  });

  assert.match(block, /CODEX PRE-PUSH REVIEW BEGIN/);
  assert.match(block, /Repository: C:\\repo/);
  assert.match(block, /Head: abc123/);
  assert.match(block, /refs\/heads\/main abc123 -> refs\/heads\/main def456/);
  assert.match(block, /- src\/app\.js/);
  assert.match(block, /No issues found\./);
  assert.match(block, /CODEX PRE-PUSH REVIEW END/);
});

test("buildReviewPrompt asks for a Japanese product-quality evaluation", () => {
  const prompt = buildReviewPrompt();

  assert.match(prompt, /Japanese|日本語/);
  assert.match(prompt, /完成度20%/);
  assert.match(prompt, /修正には/);
  assert.match(prompt, /product-quality evaluation/);
});

test("dry run prints review context without invoking Codex", () => {
  const dir = makeRepo();
  try {
    writeFileSync(join(dir, "app.js"), "console.log('hello');\n", "utf8");
    git(dir, ["add", "app.js"]);
    git(dir, ["commit", "-m", "add app"]);

    const base = git(dir, ["rev-parse", "HEAD~1"]);
    const result = spawnSync(process.execPath, [cliPath], {
      cwd: dir,
      encoding: "utf8",
      input: `refs/heads/main ${git(dir, ["rev-parse", "HEAD"])} refs/heads/main ${base}\n`,
      env: {
        ...process.env,
        CODEX_REVIEW_BASE: base,
        CODEX_REVIEW_DRY_RUN: "1"
      }
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /dry run completed/);
    assert.match(result.stdout, /refs\/heads\/main/);
    assert.match(result.stdout, /app\.js/);
    assert.equal(existsSync(join(dir, ".git", "codex-review", "pre-push-review.md")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("dry run from a subdirectory does not write review files", () => {
  const dir = makeRepo();
  try {
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src", "app.js"), "console.log('hello');\n", "utf8");
    git(dir, ["add", "src/app.js"]);
    git(dir, ["commit", "-m", "add app"]);

    const base = git(dir, ["rev-parse", "HEAD~1"]);
    const result = spawnSync(process.execPath, [cliPath], {
      cwd: join(dir, "src"),
      encoding: "utf8",
      env: {
        ...process.env,
        CODEX_REVIEW_BASE: base,
        CODEX_REVIEW_DRY_RUN: "1"
      }
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /src\/app\.js|src\\app\.js/);
    assert.equal(existsSync(join(dir, ".git", "codex-review")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("successful Codex review allows the push", () => {
  const dir = makeRepo();
  try {
    writeFileSync(join(dir, "app.js"), "console.log('block');\n", "utf8");
    git(dir, ["add", "app.js"]);
    git(dir, ["commit", "-m", "add app"]);

    const mockCodex = join(dir, process.platform === "win32" ? "mock-codex.cmd" : "mock-codex");
    const mockBody = process.platform === "win32"
      ? "@echo off\r\necho finding\r\necho CODEX_REVIEW_BLOCK\r\n"
      : "#!/bin/sh\necho finding\necho CODEX_REVIEW_BLOCK\n";
    writeFileSync(mockCodex, mockBody, "utf8");

    const base = git(dir, ["rev-parse", "HEAD~1"]);
    const result = spawnSync(process.execPath, [cliPath], {
      cwd: dir,
      encoding: "utf8",
      input: `refs/heads/master ${git(dir, ["rev-parse", "HEAD"])} refs/heads/master ${base}\n`,
      env: {
        ...process.env,
        CODEX_REVIEW_BASE: base,
        CODEX_REVIEW_CODEX_CMD: mockCodex
      }
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /CODEX_REVIEW_BLOCK/);
    assert.match(result.stdout, /refs\/heads\/master/);
    assert.match(result.stdout, /CODEX PRE-PUSH REVIEW BEGIN/);
    assert.match(result.stdout, /CODEX PRE-PUSH REVIEW END/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
