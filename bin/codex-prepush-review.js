#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const ZERO_SHA = "0000000000000000000000000000000000000000";

export function run(command, args, options = {}) {
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(command)) {
    const quote = (value) => `"${String(value).replaceAll('"', '\\"')}"`;
    return spawnSync([quote(command), ...args.map(quote)].join(" "), {
      encoding: "utf8",
      shell: true,
      ...options
    });
  }

  return spawnSync(command, args, {
    encoding: "utf8",
    ...options
  });
}

export function git(args, options = {}) {
  return run("git", args, options);
}

export function clean(value) {
  return String(value ?? "").trim();
}

export function getRepoRoot() {
  const result = git(["rev-parse", "--show-toplevel"]);
  if (result.status !== 0) {
    throw new Error("This command must be run inside a Git repository.");
  }
  return clean(result.stdout);
}

export function getCurrentBranch() {
  const result = git(["branch", "--show-current"]);
  return result.status === 0 ? clean(result.stdout) : "";
}

export function getUpstream() {
  const result = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"]);
  return result.status === 0 ? clean(result.stdout) : "";
}

export function getMergeBase(ref) {
  if (!ref) return "";
  const result = git(["merge-base", "HEAD", ref]);
  return result.status === 0 ? clean(result.stdout) : "";
}

export function getPreviousCommit() {
  const result = git(["rev-parse", "--verify", "HEAD~1"]);
  return result.status === 0 ? clean(result.stdout) : "";
}

export function getEmptyTree() {
  const result = git(["hash-object", "-t", "tree", "/dev/null"]);
  if (result.status !== 0) {
    throw new Error(`Could not create empty tree hash: ${result.stderr || result.stdout}`);
  }
  return clean(result.stdout);
}

export function getChangedFiles(base) {
  const head = git(["rev-parse", "--verify", "HEAD"]);
  if (head.status !== 0) {
    const staged = git(["diff", "--name-only", "--cached"]);
    if (staged.status !== 0) {
      throw new Error(`Could not list staged files: ${staged.stderr || staged.stdout}`);
    }
    return clean(staged.stdout)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  let result = git(["diff", "--name-only", `${base}...HEAD`]);
  if (result.status !== 0) {
    result = git(["diff", "--name-only", base, "HEAD"]);
  }
  if (result.status !== 0) {
    throw new Error(`Could not list changed files: ${result.stderr || result.stdout}`);
  }
  return clean(result.stdout)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function readStdin() {
  try {
    return process.stdin.isTTY ? "" : process.stdin.read()?.toString("utf8") ?? "";
  } catch {
    return "";
  }
}

export function parsePrePushStdin(input) {
  return clean(input)
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length >= 4)
    .map(([localRef, localSha, remoteRef, remoteSha]) => ({
      localRef,
      localSha,
      remoteRef,
      remoteSha
    }));
}

export function chooseBase({ explicitBase, prePushRefs }) {
  if (explicitBase) return explicitBase;

  const pushedRef = prePushRefs.find((ref) => ref.localSha && ref.localSha !== ZERO_SHA);
  if (pushedRef?.remoteSha && pushedRef.remoteSha !== ZERO_SHA) {
    return pushedRef.remoteSha;
  }

  const upstream = getUpstream();
  const mergeBase = getMergeBase(upstream);
  if (mergeBase) return mergeBase;

  const previousCommit = getPreviousCommit();
  if (previousCommit) return previousCommit;

  return getEmptyTree();
}

export function ensureReportDir(repoRoot) {
  const result = git(["rev-parse", "--git-path", "codex-review"], { cwd: repoRoot });
  const gitPath = result.status === 0 ? clean(result.stdout) : join(".git", "codex-review");
  const dir = isAbsolute(gitPath) ? gitPath : join(repoRoot, gitPath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveReport(repoRoot, content) {
  const reportPath = join(ensureReportDir(repoRoot), "pre-push-review.md");
  writeFileSync(reportPath, content, "utf8");
  return reportPath;
}

export function main(env = process.env) {
  const repoRoot = getRepoRoot();
  const prePushRefs = parsePrePushStdin(readStdin());
  const base = chooseBase({
    explicitBase: env.CODEX_REVIEW_BASE,
    prePushRefs
  });
  const branch = getCurrentBranch();
  const changedFiles = getChangedFiles(base);

  if (changedFiles.length === 0) {
    console.log("Codex pre-push review: no outgoing changes detected.");
    return 0;
  }

  const reportHeader = [
    "# Codex Pre-push Review",
    "",
    `Branch: ${branch || "(unknown)"}`,
    `Base: ${base}`,
    "",
    "## Changed Files",
    "",
    ...changedFiles.map((file) => `- ${file}`),
    "",
    "## Review",
    ""
  ].join("\n");

  if (env.CODEX_REVIEW_DRY_RUN === "1") {
    const reportPath = saveReport(repoRoot, `${reportHeader}Dry run. Codex was not invoked.\n`);
    console.log(`Codex pre-push review dry run completed: ${reportPath}`);
    return 0;
  }

  const codexCommand = env.CODEX_REVIEW_CODEX_CMD || "codex";
  const codexArgs = ["review", "--base", base];
  const result = run(codexCommand, codexArgs, { cwd: repoRoot });
  const reviewOutput = (result.stdout || "").trim();
  const diagnostics = (result.stderr || "").trim();
  const report = diagnostics
    ? `${reportHeader}${reviewOutput || "(no review output)"}\n\n## Diagnostics\n\n${diagnostics}\n`
    : `${reportHeader}${reviewOutput || "(no review output)"}\n`;
  const reportPath = saveReport(repoRoot, report);

  console.log(reviewOutput || "Codex review produced no output.");
  if (diagnostics) {
    console.error(`Codex emitted diagnostics; full output saved in ${reportPath}`);
  }
  console.log(`\nCodex pre-push review saved: ${reportPath}`);

  if (result.status !== 0) {
    if (diagnostics) console.error(diagnostics);
    console.error(`Codex review failed with exit code ${result.status}. Push stopped.`);
    return result.status || 1;
  }

  return 0;
}

const entryPoint = fileURLToPath(import.meta.url);
if (process.argv[1] && entryPoint === process.argv[1]) {
  process.exitCode = main();
}
