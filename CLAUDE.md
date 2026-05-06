# Claude Instructions

When the user asks you to push Git changes:

- Execute `git push` normally.
- Copy the full `CODEX PRE-PUSH REVIEW` block from the command output into your reply.
- Keep the review text intact so the user can inspect it in the UI.
- The hook does not create review files.
