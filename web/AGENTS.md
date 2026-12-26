<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Tests

- **Every route needs an E2E test.** The test calls the running server over HTTP and uses the real
  local Postgres: no mocks of the server or the database. A new or changed route comes with its test
  in the same pull request.
- ESLint blocks Vitest's mock functions, and a test that runs no `expect` fails (`requireAssertions`).
- The test path follows the route: `app/api/v1/status/route.ts` -> `test/api/v1/status.test.ts`.
- `npm test` starts the database (Docker), builds the app, starts it once (`test/server.ts`), runs
  every test and stops the server. Tests read the server address with `inject("url")`.

## Git: GitHub Flow

- `main` is always deployable and only changes through pull requests.
- Start every branch from an up-to-date `main`: `git switch main && git pull --ff-only && git switch -c <type>/<topic>`.
- Open a pull request, wait for the required checks and merge only when they are green.
- After the merge, go back to `main`, pull, and delete the branch, local and remote:
  `git branch -d <branch> && git push origin --delete <branch>`.
