#!/usr/bin/env bash
# Offline self-checks for sync-template.sh. All merges happen in temporary
# fixture repos; url.insteadOf redirects the official template URL locally.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPT="$ROOT/scripts/sync-template.sh"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

export GIT_AUTHOR_NAME=test GIT_AUTHOR_EMAIL=test@example.com
export GIT_COMMITTER_NAME=test GIT_COMMITTER_EMAIL=test@example.com
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null
export GIT_TERMINAL_PROMPT=0

bash -n "$SCRIPT"
bash -n "$0"

fail() { echo "FAIL: $*" >&2; exit 1; }
assert_eq() { [[ "$1" == "$2" ]] || fail "$3: expected [$2] got [$1]"; }
assert_contains() { [[ "$1" == *"$2"* ]] || fail "$3: missing [$2] in [$1]"; }

commit_all() { # commit_all <repo> <message>
    git -C "$1" add -A
    git -C "$1" commit -qm "$2"
}
map_template() { # map_template <repo> <template-dir>
    git -C "$1" config "url.$2.insteadOf" \
        https://github.com/fastapi/full-stack-fastapi-template.git
}

out="" status=0
run_sync() { # run_sync <repo> [script-override]
    set +e
    out=$(cd "$1" && bash "${2:-$SCRIPT}" 2>&1)
    status=$?
    set -e
}
commit_sync() { # commit_sync <repo> — run the exact command the script printed
    local line msg extra
    line=$(printf '%s\n' "$out" | grep '^  git commit -m "') ||
        fail "no commit command printed"
    msg=${line#  git commit -m \"}
    extra=${msg#*\"}
    msg=${msg%%\"*}
    [[ -z "$extra" || "$extra" == " --allow-empty" ]] ||
        fail "unexpected commit suffix [$extra]"
    git -C "$1" commit -qm "$msg" ${extra:+--allow-empty}
    git -C "$1" log -1 --format=format:%B |
        python3 "$ROOT/scripts/check_commit_message.py" -
}

# --- Chain fixture: conflicted line, unrelated edit, same-line edit again ---
chain=$WORK/chain
git init -q -b master "$chain/tmpl"
printf 'l1-base\nmid\nl2-base\n' > "$chain/tmpl/file.txt"
commit_all "$chain/tmpl" t1
T1=$(git -C "$chain/tmpl" rev-parse HEAD)
printf 'other\n' > "$chain/tmpl/other.txt"
commit_all "$chain/tmpl" t2
T2=$(git -C "$chain/tmpl" rev-parse HEAD)
printf 'l1-updated\nmid\nl2-base\n' > "$chain/tmpl/file.txt"
commit_all "$chain/tmpl" t3
T3=$(git -C "$chain/tmpl" rev-parse HEAD)

proj=$chain/proj
git init -q -b develop "$proj"
map_template "$proj" "$chain/tmpl"
printf 'l1-base\nmid\nl2-base\n' > "$proj/file.txt"
printf 'local\n' > "$proj/local.txt"
commit_all "$proj" "feat(innonow): initialize the project"
printf 'l1-project\nmid\nl2-base\n' > "$proj/file.txt"
printf 'other\n' > "$proj/other.txt"
git -C "$proj" add -A
git -C "$proj" commit -qm \
    "chore(innonow): sync full-stack-fastapi-template ${T1:0:7}..${T2:0:7}"
head_before=$(git -C "$proj" rev-parse HEAD)

# A conflicting update pauses before committing and lists the path.
run_sync "$proj"
assert_eq "$status" 1 "conflict exit status"
assert_contains "$out" "Resolve these conflicts" "conflict guidance"
assert_eq "$(git -C "$proj" diff --name-only --diff-filter=U)" "file.txt" \
    "conflicted path"

# Cancel restores the pre-sync state; a retry reaches the same conflict.
git -C "$proj" reset --merge HEAD
assert_eq "$(git -C "$proj" status --porcelain)" "" "cancel leaves clean status"
assert_eq "$(git -C "$proj" rev-parse HEAD)" "$head_before" "cancel keeps HEAD"
assert_eq "$(cat "$proj/file.txt")" "$(printf 'l1-project\nmid\nl2-base')" \
    "cancel restores file"
run_sync "$proj"
assert_eq "$status" 1 "retry conflict status"

# Keep the project value; the printed command records the reviewed range.
printf 'l1-project\nmid\nl2-base\n' > "$proj/file.txt"
git -C "$proj" add file.txt
assert_contains "$out" "--allow-empty" "empty-resolution hint"
commit_sync "$proj"
assert_eq "$(git -C "$proj" log -1 --format=%s)" \
    "chore(innonow): sync full-stack-fastapi-template ${T2:0:7}..${T3:0:7}" \
    "sync subject"
assert_eq "$(git -C "$proj" show -s --format=%P HEAD)" "$head_before" \
    "single parent"
assert_eq "$(cat "$proj/file.txt")" "$(printf 'l1-project\nmid\nl2-base')" \
    "resolution kept"
assert_eq "$(cat "$proj/local.txt")" "local" "local file kept"

# Syncing the same target again reports up to date.
run_sync "$proj"
assert_eq "$status" 0 "up-to-date status"
assert_contains "$out" "Template is up to date." "up-to-date message"

# An unrelated upstream edit keeps the earlier resolution automatically.
printf 'l1-updated\nmid\nl2-updated\n' > "$chain/tmpl/file.txt"
commit_all "$chain/tmpl" t4
T4=$(git -C "$chain/tmpl" rev-parse HEAD)
run_sync "$proj"
assert_eq "$status" 0 "unrelated edit status"
assert_eq "$(cat "$proj/file.txt")" "$(printf 'l1-project\nmid\nl2-updated')" \
    "prior resolution preserved"
commit_sync "$proj"
assert_eq "$(git -C "$proj" log -1 --format=%s)" \
    "chore(innonow): sync full-stack-fastapi-template ${T3:0:7}..${T4:0:7}" \
    "next range starts at previous end"

# A new upstream edit to the resolved line conflicts again.
printf 'l1-upstream-new\nmid\nl2-updated\n' > "$chain/tmpl/file.txt"
commit_all "$chain/tmpl" t5
T5=$(git -C "$chain/tmpl" rev-parse HEAD)
run_sync "$proj"
assert_eq "$status" 1 "same-line edit conflicts again"
git -C "$proj" reset --merge HEAD

# --- Guards, reusing the clean chain project ---
git -C "$proj" switch -q -c other
run_sync "$proj"
assert_contains "$out" "Switch to develop" "wrong branch message"
git -C "$proj" switch -q develop
git -C "$proj" branch -q -D other

printf 'x\n' > "$proj/untracked.txt"
run_sync "$proj"
assert_contains "$out" "Commit or stash" "dirty worktree message"
rm "$proj/untracked.txt"

touch "$proj/.git/MERGE_HEAD"
run_sync "$proj"
assert_contains "$out" "Finish or abort" "merge-state message"
rm "$proj/.git/MERGE_HEAD"
touch "$proj/.git/BISECT_START"
run_sync "$proj"
assert_contains "$out" "Finish or abort" "bisect-state message"
rm "$proj/.git/BISECT_START"

# --- Invalid recorded ranges ---
bad=$WORK/bad
git init -q -b develop "$bad"
map_template "$bad" "$chain/tmpl"
printf 'l1-base\nmid\nl2-base\n' > "$bad/file.txt"
commit_all "$bad" "feat(innonow): initialize the project"
git -C "$bad" commit -q --allow-empty -m \
    "chore(innonow): sync full-stack-fastapi-template nonsense"
run_sync "$bad"
assert_contains "$out" "Invalid template sync subject" "malformed range"
git -C "$bad" commit -q --amend --allow-empty -m \
    "chore(innonow): sync full-stack-fastapi-template ${T2:0:7}..${T1:0:7}"
run_sync "$bad"
assert_contains "$out" "Invalid template sync range" "reversed range"
own=$(git -C "$bad" rev-parse --short=7 HEAD~1)
git -C "$bad" commit -q --amend --allow-empty -m \
    "chore(innonow): sync full-stack-fastapi-template ${T1:0:7}..$own"
run_sync "$bad"
assert_contains "$out" "Cannot uniquely resolve" "SHA outside template history"
# A sync title in a commit body is not a recorded sync.
git -C "$bad" commit -q --amend --allow-empty -m "feat(innonow): unrelated" -m \
    "chore(innonow): sync full-stack-fastapi-template ${T1:0:7}..${T2:0:7}"
run_sync "$bad"
assert_contains "$out" "Initial template revision" "body-only title ignored"

# --- First sync: the pinned initial revision cannot exist in a fixture, so
# substitute only that constant; every other line runs as shipped. ---
first=$WORK/first
git init -q -b develop "$first"
map_template "$first" "$chain/tmpl"
printf 'l1-base\nmid\nl2-base\n' > "$first/file.txt"
commit_all "$first" "feat(innonow): initialize the project"
sed "s/^base=77e550a.*/base=$T1/" "$SCRIPT" > "$WORK/sync-first.sh"
run_sync "$first" "$WORK/sync-first.sh"
assert_eq "$status" 0 "first sync status"
commit_sync "$first"
assert_eq "$(git -C "$first" log -1 --format=%s)" \
    "chore(innonow): sync full-stack-fastapi-template ${T1:0:7}..${T5:0:7}" \
    "first sync subject"
run_sync "$first" "$WORK/sync-first.sh"
assert_contains "$out" "Template is up to date." "first sync up to date"

# --- Clean update and fresh clone ---
clean=$WORK/clean
git init -q -b master "$clean/tmpl"
printf 'readme\n' > "$clean/tmpl/README.md"
commit_all "$clean/tmpl" u0
U0=$(git -C "$clean/tmpl" rev-parse HEAD)
printf 'base\n' > "$clean/tmpl/base.txt"
commit_all "$clean/tmpl" u1
U1=$(git -C "$clean/tmpl" rev-parse HEAD)
printf 'updated\n' > "$clean/tmpl/base.txt"
printf 'new\n' > "$clean/tmpl/new.txt"
commit_all "$clean/tmpl" u2
U2=$(git -C "$clean/tmpl" rev-parse HEAD)

cproj=$clean/proj
git init -q -b develop "$cproj"
map_template "$cproj" "$clean/tmpl"
printf 'base\n' > "$cproj/base.txt"
printf 'local\n' > "$cproj/local.txt"
commit_all "$cproj" "feat(innonow): initialize the project"
printf 'readme\n' > "$cproj/README.md"
git -C "$cproj" add -A
git -C "$cproj" commit -qm \
    "chore(innonow): sync full-stack-fastapi-template ${U0:0:7}..${U1:0:7}"
run_sync "$cproj"
assert_eq "$status" 0 "clean sync status"
assert_eq "$(cat "$cproj/base.txt")" "updated" "clean update applied"
assert_eq "$(cat "$cproj/local.txt")" "local" "local file untouched"
assert_eq "$(git -C "$cproj" diff --cached --name-only)" \
    "$(printf 'base.txt\nnew.txt')" "staged paths"
commit_sync "$cproj"

# A fresh clone has no template objects and continues from the recorded range.
git clone -q "file://$cproj" "$WORK/clone"
map_template "$WORK/clone" "$clean/tmpl"
if git -C "$WORK/clone" cat-file -e "$U2^{commit}" 2>/dev/null; then
    fail "clone should not contain template objects"
fi
printf 'next\n' > "$clean/tmpl/next.txt"
commit_all "$clean/tmpl" u3
U3=$(git -C "$clean/tmpl" rev-parse HEAD)
run_sync "$WORK/clone"
assert_eq "$status" 0 "clone sync status"
commit_sync "$WORK/clone"
assert_eq "$(git -C "$WORK/clone" log -1 --format=%s)" \
    "chore(innonow): sync full-stack-fastapi-template ${U2:0:7}..${U3:0:7}" \
    "clone continues recorded range"

# An ignored local file blocking an incoming path is reported, not replaced.
printf 'blocked\n' > "$clean/tmpl/blocked.txt"
commit_all "$clean/tmpl" u4
printf 'blocked.txt\n' > "$cproj/.gitignore"
commit_all "$cproj" "chore(innonow): ignore local artifacts"
printf 'mine\n' > "$cproj/blocked.txt"
run_sync "$cproj"
assert_eq "$status" 1 "collision status"
assert_contains "$out" "Move the local files" "collision guidance"
assert_contains "$out" "blocked.txt" "collision path"
assert_eq "$(cat "$cproj/blocked.txt")" "mine" "ignored file untouched"
rm "$cproj/blocked.txt"

# A shallow clone without a visible sync title asks for the full history.
git -C "$cproj" commit -q --allow-empty -m "feat(innonow): later work"
git clone -q --depth 1 "file://$cproj" "$WORK/shallow"
map_template "$WORK/shallow" "$clean/tmpl"
run_sync "$WORK/shallow"
assert_contains "$out" "Fetch the full develop history" "shallow guard"

echo "sync-template self-checks passed."
