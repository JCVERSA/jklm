# Arena session rules — repo JCVERSA/jklm

Permanent owner instructions (recorded 26/12/2026, valid for all Arena
sessions on this repo). Adapted from `JCVERSA/nebula-p` `ARENA_RULES.md`.

## Pull requests and branches

1. **Never open a pull request.**
2. **Never close an existing pull request.** (No PR exists on jklm today;
   if one ever appears, leave it as is — don't touch it, don't close it.)
3. **Never merge the working branch.** `arena/ca2819fd-jklm` IS the de facto
   main branch: all work is committed and pushed there, directly. No merge,
   no rebase to another branch, no squash. (If a future Arena session
   branches anew from `main`, update this file with the new branch name.)

The branch `arena/ca2819fd-jklm` carries the whole project — BombParty Live
app (repo root: `server.ts`, `src/`), the manager (`manage.sh`, command
`bombparty`) and the installer (`scripts/install.sh`) — it is the only
living branch.

## Sync to the production repo (JCVERSA/jklm, branch `main`)

4. **After each update delivered on `arena/ca2819fd-jklm`**, sync
   `JCVERSA/jklm` (branch `main`) — it is THE deployment repo. The one-line
   installer (`curl … raw.githubusercontent.com/JCVERSA/jklm/arena/ca2819fd-jklm/scripts/install.sh`)
   clones the **arena branch** directly (default `BRANCH` in
   `scripts/install.sh`), and `bombparty update` / `./manage.sh update` do
   their `git pull --ff-only` on the branch the clone tracks (the arena
   branch). The sync is done **from the owner's PC** (Arena sessions work on
   the arena branch only — they never push `main`).

   **Full sync (option A, like nebula-p)**: push the tree IN ENTIRETY —
   `ARENA_RULES.md` and dev workflows included (no filtering). Canonical
   command (PowerShell):

   ```
   cd <path>\to\jklm; git fetch https://github.com/JCVERSA/jklm.git arena/ca2819fd-jklm; git rev-parse --short FETCH_HEAD; git read-tree --reset -u FETCH_HEAD; git status; git commit -m "sync <version> (<short summary>)"; git push origin main
   ```

   The hash printed by `git rev-parse --short FETCH_HEAD` must match the
   hash in the final report — otherwise, do not push (tree being updated).

   Commit message: `sync <version> (<summary>)` — e.g.
   `sync 0.1.0 (APP_URL/PORT, bombparty manager, watchdog, anti-OOM)`.
   (jklm has no version scheme yet — `package.json` says `0.0.0`; use the
   short summary, or bump the version in `package.json` when it matters.)

   Then, on the VPS (in the deployment): `bombparty update` (or
   `./manage.sh update`) — pull + install + build + restart, protected by
   the update lock. Verify with `bombparty doctor` (health, memory caps).

   Sync status: **no production sync yet** — initial sync pending.
   Working-branch state known to the owner: `eef6a76` (APP_URL/PORT env,
   one-line installer, `bombparty` manager, watchdog, anti-OOM).
