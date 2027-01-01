## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Working agreement

### 1. Confirm before executing (every change)

Before making any change to code, files or configuration:

1. Write a short confirmation in bullet points:
   - what you understood the request to be,
   - what you will change (files and behavior),
   - what you will deliberately NOT touch.
2. State any assumption or ambiguity explicitly, so it can be corrected at this stage.
3. Stop and wait. If the scope is right, the user approves. If not, the user corrects it and you confirm again.
4. Only after explicit approval, edit code. Do not edit, create or delete anything before that.

Read-only work (reading files, searching, explaining) does not need confirmation.

### 2. Delivery after every code revision

End the reply with these items, in this order:

1. **One single code box, ready to copy-paste**, containing in this order:
   - the PowerShell commands that create a new branch, add and commit each changed file separately (one commit per file), and push;
   - the `gh issue create` command;
   - the `gh pr create` command (title and body), linked to the issue with `Closes #N`.
2. **Two code review sentences, each in its own code box:** one to submit as a **Comment** review and one to submit as an **Approval** review. Tailor both to the actual changes in the PR.
3. **Release**, created with `gh release create`, but only once every 5 successfully merged PRs since the last release (not after each PR; omit this item from replies in between). The version tag goes up with every release: patch counts from 0 to 9, then the minor increases and the patch resets (`v1.0.0` ... `v1.0.9`, then `v1.1.0`, and so on). Check the latest tag with `gh release list` and count merged PRs with `gh pr list --state merged` before proposing a release. When one session handles several repos, count per repo.

### 3. Git and gh command rules

- Give one single path only. Never offer A/B options for commands.
- The user merges each PR right after running the commands, so assume the previous PR is already merged and start every change from an updated `main` on a new branch.
- Never pass a multi-line body that contains double quotes through `--body $var`. Windows PowerShell splits the arguments and the PR is not created. Write the body to a temporary file and use `--body-file` (and `--notes-file` for releases).
- Test the commands before handing them over so they do not fail. If you cannot run PowerShell or gh in your environment, say so plainly.
- Keep PowerShell strings and comments ASCII-only, save scripts as UTF-8 with BOM, and never put backticks inside here-strings.