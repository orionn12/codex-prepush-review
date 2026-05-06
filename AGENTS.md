# Agent Instructions

When the user asks you to push Git changes from this workspace:

- Run the normal `git push` command.
- If stdout contains a block from `===== CODEX PRE-PUSH REVIEW BEGIN =====` through `===== CODEX PRE-PUSH REVIEW END =====`, paste that whole block into your chat response.
- Do not summarize or omit the review block unless the user explicitly asks for a summary.
- If the push fails, include the full failure output and say that the push did not complete.
- Do not look for a saved review file. The review is intentionally printed to command output only.
