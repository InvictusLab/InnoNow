#!/usr/bin/env bash
set -euo pipefail

die() {
    echo "$*" >&2
    exit 1
}

git_dir=$(git rev-parse --absolute-git-dir)
repo_root=$(git rev-parse --show-toplevel)
cd "$repo_root"
for state in MERGE_HEAD rebase-merge rebase-apply CHERRY_PICK_HEAD REVERT_HEAD sequencer BISECT_START; do
    if [[ -e "$git_dir/$state" ]]; then
        die "Finish or abort the current Git operation before syncing the template ($state)."
    fi
done
[[ $(git branch --show-current) == develop ]] || die "Switch to develop before syncing the template."
changes=$(git status --porcelain --untracked-files=normal --ignore-submodules=none)
[[ -z "$changes" ]] || die "Commit or stash your local changes, including untracked files, before syncing."

template_url=https://github.com/fastapi/full-stack-fastapi-template.git
prefix="chore(innonow): sync full-stack-fastapi-template"
base=77e550a73bb49dd2967622c5ed11bf7a49603c93
# Pin this fetch independently of other fetches, then release its ref on exit.
template_ref=refs/innonow/template/fetch-$$
trap 'git update-ref -d "$template_ref"' EXIT
git fetch --no-tags --no-write-fetch-head "$template_url" "refs/heads/master:$template_ref"
target=$(git rev-parse --verify "$template_ref^{commit}")

# Git's --grep can also match a commit body. Only a sync subject on the
# develop mainline records a completed update.
subject=$(git log --first-parent --format=%s --fixed-strings --grep="$prefix" HEAD -- |
    awk -v prefix="$prefix" '!found && ($0 == prefix || index($0, prefix " ") == 1) { print; found = 1 }')
if [[ -n "$subject" ]]; then
    range=${subject#"$prefix "}
    [[ "$range" =~ ^([0-9a-f]{7,64})\.\.([0-9a-f]{7,64})$ ]] || die "Invalid template sync subject: $subject"
    from_short=${BASH_REMATCH[1]}
    to_short=${BASH_REMATCH[2]}

    # Resolve abbreviations within the fetched template history, independent
    # of similarly named refs or objects belonging to the project.
    template_history=$(git rev-list "$target")
    resolve_template_commit() {
        local matches
        matches=$(awk -v sha="$1" 'index($0, sha) == 1' <<< "$template_history")
        [[ -n "$matches" && "$matches" != *$'\n'* ]] || die "Cannot uniquely resolve $1 in template history."
        printf '%s\n' "$matches"
    }
    from=$(resolve_template_commit "$from_short")
    base=$(resolve_template_commit "$to_short")
    git merge-base --is-ancestor "$from" "$base" || die "Invalid template sync range: $range"
elif [[ $(git rev-parse --is-shallow-repository) == true ]]; then
    die "No sync commit in the visible project history. Fetch the full develop history and retry."
else
    git merge-base --is-ancestor "$base" "$target" || die "Initial template revision $base is outside the fetched template history."
fi
if [[ "$base" == "$target" ]]; then
    echo "Template is up to date."
    exit 0
fi

# Git can replace ignored files during a three-way merge. Check incoming paths
# and any file or symlink blocking a parent directory. Keep paths NUL-delimited
# until Git formats the names for display.
collisions=$(
    git diff --no-renames --name-only --diff-filter=AMT -z "$base" "$target" |
        while IFS= read -r -d '' path; do
            printf '%s\0' "$path"
            while [[ "$path" == */* ]]; do
                path=${path%/*}
                if [[ -L "$path" || ( -e "$path" && ! -d "$path" ) ]]; then
                    printf '%s\0' "$path"
                fi
            done
        done | xargs -0 -r git --literal-pathspecs ls-files --others --directory --
)
[[ -z "$collisions" ]] || die "Move the local files in the way of the template update before syncing:
$collisions"

old=$(git rev-parse --short=7 "$base")
new=$(git rev-parse --short=7 "$target")
message="$prefix $old..$new"
# Represent the whole upstream delta as one change. Applying it to the index
# preserves Git's three-way conflict handling and keeps develop's own ancestry.
delta=$(git -c user.name="Template Sync" -c user.email="template@localhost" \
    commit-tree "$target^{tree}" -p "$base" -m "$message")
merge_status=0
git cherry-pick --no-commit --no-rerere-autoupdate "$delta" || merge_status=$?
if (( merge_status != 0 )); then
    [[ -n $(git ls-files --unmerged) ]] || exit "$merge_status"
    echo "Resolve these conflicts and stage the results with git add or git rm:"
    git diff --name-only --diff-filter=U
fi
# Resolving every conflict in favor of the project can also leave an empty diff.
empty_option=""
if (( merge_status != 0 )) || git diff --cached --quiet; then
    empty_option=" --allow-empty"
fi
printf 'Review and test the changes, then commit:\n  git commit -m "%s"%s\n' "$message" "$empty_option"
echo "To cancel the pending sync from the initially clean worktree: git reset --merge HEAD"
exit "$merge_status"
