#!/usr/bin/env bash
# Build the static spec-site tree for GitHub Pages (one directory per release tag).
# Usage: scripts/build-pages.sh [--verify-tags <git-remote-or-url> | --preview-0.4.0] [outdir]
#   outdir defaults to /tmp/rk-pages-out and must be outside the git repo.
#   --verify-tags (optional, uses the network): fail if any data file's "commit"
#   differs from the peeled commit of that tag on the given (public) remote, and
#   if any covered tag (see "covers" in site/data/versions.json) is not a public tag.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd -P)"
verify=""; preview=""; out_arg=""
while [ $# -gt 0 ]; do
  case "$1" in
    --verify-tags) [ $# -ge 2 ] || { echo "--verify-tags needs a remote or url" >&2; exit 1; }; verify="$2"; shift 2;;
    --preview-0.4.0) preview=1; shift;;
    --*) echo "unknown flag: $1" >&2; exit 1;;
    *) out_arg="$1"; shift;;
  esac
done
if [ -n "$preview" ] && [ -n "$verify" ]; then
  echo "an unreleased preview cannot be included in a tag-verified build" >&2
  exit 1
fi
out="${out_arg:-/tmp/rk-pages-out}"
mkdir -p "$out"; out="$(cd "$out" && pwd -P)"
top="$(cd "$(git -C "$here" rev-parse --show-toplevel)" && pwd -P)"
case "$out/" in "$top"/*|"$here"/*) echo "refusing to write inside the git repo: $out" >&2; exit 1;; esac
[ "$out" != "/" ] || { echo "bad outdir" >&2; exit 1; }
site="$here/site"
python3 - "$site" <<'PY'
import json,os,re,sys
s=sys.argv[1]; v=json.load(open(s+"/data/versions.json")); cov=v.get("covers",{})
def key(t):
    m=re.fullmatch(r"v(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?",t)
    if not m: sys.exit("unsupported tag format "+t)
    a=m.groups(); return (int(a[0]),int(a[1]),int(a[2]),{"alpha":0,"beta":1,"rc":2,None:3}[a[3]],int(a[4] or 0))
for t in list(v["versions"])+list(cov):
    if "/" in t or t.startswith("."): sys.exit("bad tag "+t)
    key(t)
if v["default"] not in v["versions"] and v["default"] not in cov: sys.exit("default tag %s is neither a doc version nor a covered release" % v["default"])
for t in v["versions"]:
    if not os.path.isfile("%s/data/%s.json"%(s,t)): sys.exit("missing data file for "+t)
have=sorted(f[:-5] for f in os.listdir(s+"/data") if f.endswith(".json") and f!="versions.json")
if have!=sorted(v["versions"]): sys.exit("data files %s do not match versions %s"%(have,sorted(v["versions"])))
for t,d in cov.items():
    if t in v["versions"]: sys.exit("%s is both a doc version and covered"%t)
    if d not in v["versions"]: sys.exit("covers %s -> %s: not a listed doc version"%(t,d))
    earlier=[x for x in v["versions"] if key(x)<key(t)]
    if not earlier or max(earlier,key=key)!=d: sys.exit("covers %s -> %s: not the nearest earlier doc version (%s)"%(t,d,max(earlier,key=key) if earlier else "none"))
PY
if [ -n "$verify" ]; then
  bad=0
  peeled() { # $1 tag -> peeled commit (or the tag object for lightweight tags)
    w="$(git -C "$top" ls-remote --tags "$verify" "refs/tags/$1^{}" | awk '{print $1}')"
    [ -n "$w" ] || w="$(git -C "$top" ls-remote --tags "$verify" "refs/tags/$1" | awk '{print $1}')"
    printf '%s' "$w"
  }
  for t in $(python3 -c 'import json,sys;print("\n".join(json.load(open(sys.argv[1]))["versions"]))' "$site/data/versions.json"); do
    have="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["commit"])' "$site/data/$t.json")"
    want="$(peeled "$t")"
    if [ -z "$want" ]; then echo "verify-tags: tag $t not found on $verify" >&2; bad=1
    elif [ "$have" != "$want" ]; then echo "verify-tags: $t commit is $have but $verify tag is $want" >&2; bad=1
    else echo "verify-tags: $t ok"; fi
  done
  for t in $(python3 -c 'import json,sys;print("\n".join(json.load(open(sys.argv[1])).get("covers",{})))' "$site/data/versions.json"); do
    if [ -z "$(peeled "$t")" ]; then echo "verify-tags: covered tag $t not found on $verify" >&2; bad=1
    else echo "verify-tags: covered tag $t ok"; fi
  done
  [ "$bad" = 0 ] || exit 1
fi
if [ -n "$(find "$out" -mindepth 1 -maxdepth 1 -print -quit)" ]; then
  echo "refusing to overwrite nonempty output directory: $out; choose an empty directory" >&2
  exit 1
fi
mkdir -p "$out/assets" "$out/data" "$out/latest"
cp "$site"/assets/{app.css,app.js,viz.css,viz.js} "$out/assets/"
if [ -f "$site/assets/app-beta4.js" ]; then cp "$site/assets/app-beta4.js" "$out/assets/"; fi
cp -R "$site/assets/fonts" "$out/assets/fonts"
[ -d "$site/assets/brand" ] || { echo "missing site/assets/brand" >&2; exit 1; }
cp -R "$site/assets/brand" "$out/assets/brand"
cp "$site"/data/*.json "$out/data/"
touch "$out/.nojekyll"
default="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["default"])' "$site/data/versions.json")"
tags="$(python3 -c 'import json,sys;v=json.load(open(sys.argv[1]));print("\n".join(list(v["versions"])+list(v.get("covers",{}))))' "$site/data/versions.json")"
first="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["versions"][-1])' "$site/data/versions.json")"
redirect() { # $1 prefix to default dir
cat <<EOF
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Rakitsu Spec Reference</title>
<meta http-equiv="refresh" content="0; url=$1$default/">
<script>location.replace("$1$default/"+location.hash);</script></head>
<body><p><a href="$1$default/">Rakitsu Spec Reference ($default)</a></p>
<noscript><p><a href="$1$default/">Continue to $default</a></p></noscript></body></html>
EOF
}
redirect "" > "$out/index.html"
redirect "../" > "$out/latest/index.html"
{
cat <<EOF
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found - Rakitsu Spec Reference</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem}</style></head>
<body><h1>Page not found</h1>
<p>This page does not exist. Try the <a id="lt" href="latest/">latest version</a> or pick a release:</p>
<div id="notag" hidden><p><strong>No docs for this release. Docs start at $first.</strong></p>
<p lang="ja"><strong>このリリースのドキュメントはありません。ドキュメントは $first から始まります。</strong></p></div><ul id="tl">
EOF
for t in $tags; do echo "<li><a href=\"$t/\">$t</a></li>"; done
cat <<EOF
</ul>
<script>
/* A path that looks like a release tag (v<number>...) gets the "no docs for this release" message. */
if(/(^|\/)v\d/.test(location.pathname))document.getElementById("notag").hidden=false;
/* On github.io project pages the first path segment is the repo; make links absolute to it so they work at any depth. */
if(/\.github\.io$/.test(location.hostname)){var b="/"+location.pathname.split("/")[1]+"/";
Array.prototype.forEach.call(document.querySelectorAll("a"),function(a){a.setAttribute("href",b+a.getAttribute("href"));});}
</script></body></html>
EOF
} > "$out/404.html"
for t in $tags; do
  mkdir -p "$out/$t"
  python3 - "$site/index.html" "$t" "$site/data/versions.json" > "$out/$t/index.html" <<'PY'
import sys,re
h=open(sys.argv[1]).read(); t=sys.argv[2]
h=h.replace('href="assets/','href="../assets/').replace('src="assets/','src="../assets/')
h=h.replace('<script src="../assets/viz.js">','<script>window.RK_TAG=%s;</script>\n<script src="../assets/viz.js">'%__import__("json").dumps(t),1)
versions=__import__('json').load(open(sys.argv[3]))
doc=versions.get('covers', {}).get(t, t)
if doc == 'v0.3.0-beta.4':
    h=h.replace('src="../assets/app.js"', 'src="../assets/app-beta4.js"')
h=h.replace('<title>Rakitsu Spec Reference</title>','<title>Rakitsu Spec Reference %s</title>'%t,1)
assert 'RK_TAG' in h and '"../assets/app.css' in h
sys.stdout.write(h)
PY
done
for t in $tags; do
  case "$t" in
    v0.4.0|v0.4.0-alpha.*) node "$here/scripts/build-pages-preview.mjs" "$out" "$t" ;;
  esac
done
if [ -n "$preview" ]; then
  node "$here/scripts/build-pages-preview.mjs" "$out"
fi
if grep -rIEn '(href|src)="/|(["(])/(assets|data)/' "$out" >/dev/null; then echo "absolute URL found in output" >&2; exit 1; fi
echo "Built $out (default $default)"
(cd "$out" && find . -type f | sort | while read -r f; do printf '%8s  %s\n' "$(wc -c <"$f" | tr -d ' ')" "$f"; done; du -sh . | awk '{print "total "$1}')
