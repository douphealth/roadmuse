#!/usr/bin/env bash
# Publish only the tracked dist/ tree. The default is a local check.
set -euo pipefail
case "${1:---check}" in
  --check|--publish) mode=${1:---check} ;;
  *) echo "Use --check or --publish" >&2; exit 2 ;;
esac
cd "$(git rev-parse --show-toplevel)"
test -z "$(git status --porcelain --untracked-files=no)" || { echo "Commit tracked changes first." >&2; exit 1; }
source_sha=$(git rev-parse HEAD)
dist_tree=$(git rev-parse HEAD:dist)
test -s dist/index.html
if git ls-tree -r HEAD:dist | grep -E '^(120000|160000)|[[:space:]/](\.env|\.git|\.nojekyll|version\.json)([./]|$)'; then
  echo "Unexpected link, submodule or reserved file in dist." >&2; exit 1
fi
node --test tests/*.test.mjs
for module in dist/*.mjs dist/*/*.mjs; do node --check "$module"; done
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/pages.index"
git read-tree "$dist_tree"
empty=$(git hash-object -w --stdin </dev/null)
version=$(printf '{"name":"Roadmuse","source":"douphealth/roadmuse","branch":"main","commit":"%s","distTree":"%s"}\n' "$source_sha" "$dist_tree" | git hash-object -w --stdin)
git update-index --add --cacheinfo "100644,$empty,.nojekyll"
git update-index --add --cacheinfo "100644,$version,version.json"
release=$(git write-tree)
unset GIT_INDEX_FILE
echo "Release tree $release from $source_sha"
[[ $mode == --publish ]] || exit 0
for direction in fetch push; do
  if [[ $direction == push ]]; then url=$(git remote get-url --push origin); else url=$(git remote get-url origin); fi
  case "${url%.git}" in
    https://github.com/douphealth/roadmuse|git@github.com:douphealth/roadmuse|ssh://git@github.com/douphealth/roadmuse) ;;
    *) echo "Expected douphealth/roadmuse as origin." >&2; exit 1 ;;
  esac
done
git fetch --no-tags origin refs/heads/main:refs/remotes/origin/main refs/heads/gh-pages:refs/remotes/origin/gh-pages
[[ $(git rev-parse origin/main) == "$source_sha" ]] || { echo "Only the current origin/main can be published." >&2; exit 1; }
previous=$(git rev-parse origin/gh-pages)
prior_tree=$(git show "$previous:version.json" | node -e "process.stdout.write(JSON.parse(require('fs').readFileSync(0,'utf8')).distTree)")
[[ $prior_tree =~ ^[0-9a-f]{40}$ ]]
git diff --quiet "$prior_tree" "$previous^{tree}" -- . ':(exclude)version.json' ':(exclude).nojekyll' || {
  echo "Unexpected changes on gh-pages. Review the branch before publishing." >&2; exit 1
}
if [[ $(git rev-parse "$previous^{tree}") == "$release" ]]; then
  echo "This source revision is already on gh-pages."; exit 0
fi
next=$(git commit-tree "$release" -p "$previous" -p "$source_sha" -m "Publish Roadmuse from main $source_sha")
git push origin "$next:refs/heads/gh-pages"
echo "Published revision $next to gh-pages. Check the Pages build in GitHub Actions."
