#!/usr/bin/env bash
# Turns pages on demand on or off for the shopper site. Run in AWS CloudShell (us-east-1):
#   bash apneyy-pages-on-demand.sh on       the build makes the main pages, a small server makes the others when opened
#   bash apneyy-pages-on-demand.sh off      back to a plain static site with every page in the build
# Add an app id to use another app than the live one:  bash apneyy-pages-on-demand.sh on d123456789
# The site stays up while the new version builds. Safe to run again.
set -euo pipefail
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=""

MODE=${1:-}
APP=${2:-d1zwoo0p8t6i6n}
case $MODE in on|off) ;; *) echo "Say on or off, like this:  bash $0 on"; exit 1;; esac

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
aws amplify get-app --app-id "$APP" --query app > "$TMP/app.json"
BRANCH=${BRANCH:-$(jq -r '.productionBranch.branchName // ""' "$TMP/app.json")}
[ -n "$BRANCH" ] || BRANCH=$(aws amplify list-branches --app-id "$APP" --query 'branches[0].branchName' --output text)
HOST="https://$(echo "$BRANCH" | tr '/' '-').$APP.amplifyapp.com"
cp "$TMP/app.json" "$HOME/apneyy-app-before-$APP-$(date +%Y%m%d%H%M%S).json"
echo "App $(jq -r .name "$TMP/app.json"), branch $BRANCH"

# The page rules. A static page is a folder with an index.html, which this kind of hosting only finds when asked for by name.
PAGES='[
  {"source":"/business/<slug>/","target":"/business/<slug>/index.html","status":"200"},
  {"source":"/city/<state>/<city>/","target":"/city/<state>/<city>/index.html","status":"200"},
  {"source":"/city/<state>/<city>/<category>/","target":"/city/<state>/<city>/<category>/index.html","status":"200"},
  {"source":"/category/<id>/","target":"/category/<id>/index.html","status":"200"},
  {"source":"/events/<id>/","target":"/events/<id>/index.html","status":"200"},
  {"source":"/<page>/","target":"/<page>/index.html","status":"200"},
  {"source":"/","target":"/index.html","status":"200"}
]'
SHELL_RULE='[{"source":"</^[^.]+$/>","target":"/index.csr.html","status":"404-200"}]'

# Rules of other kinds, such as www to apneyy.com, are kept.
rules() { # $1 = the rules to put in place of ours
  jq -c --argjson new "$1" --argjson ours "$(jq -c -n --argjson a "$PAGES" --argjson b "$SHELL_RULE" '$a + $b | map(.source)')" \
    '[(.customRules // [])[] | select(.source as $s | $ours | index($s) | not) | with_entries(select(.value != null))] + $new' "$TMP/app.json"
}
set_rules() { aws amplify update-app --app-id "$APP" --custom-rules "$(rules "$1")" >/dev/null; }

build() {
  JOB=$(aws amplify start-job --app-id "$APP" --branch-name "$BRANCH" --job-type RELEASE --query jobSummary.jobId --output text)
  echo "Building (job $JOB). This takes about 10 minutes; keep this window open."
  for _ in $(seq 1 120); do
    sleep 20
    S=$(aws amplify get-job --app-id "$APP" --branch-name "$BRANCH" --job-id "$JOB" --query job.summary.status --output text)
    case $S in
      SUCCEED) echo "Built and live"; return 0;;
      FAILED|CANCELLED) echo "The build ended as $S. The site still shows the version from before."; return 1;;
    esac
  done
  echo "Still building after 40 minutes. Please send this line back."; return 1
}

# Everything else set on the app stays as it is.
envs() { jq -c "(.environmentVariables // {}) | $1" "$TMP/app.json"; }

if [ "$MODE" = off ]; then
  aws amplify update-app --app-id "$APP" --platform WEB --environment-variables "$(envs 'del(.APNEYY_ON_DEMAND)')" >/dev/null
  build || exit 1
  set_rules "$SHELL_RULE"
  echo "DONE: $HOST is a plain static site again."
  exit 0
fi

# This kind of hosting writes its log with a role.
ROLE_ARN=$(jq -r '.iamServiceRoleArn // ""' "$TMP/app.json")
if [ -z "$ROLE_ARN" ]; then
  ROLE=apneyy-amplify-logs
  ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
  if ! aws iam get-role --role-name $ROLE >/dev/null 2>&1; then
    aws iam create-role --role-name $ROLE --assume-role-policy-document \
      '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"amplify.amazonaws.com"},"Action":"sts:AssumeRole","Condition":{"StringEquals":{"aws:SourceAccount":"'"$ACCOUNT"'"}}}]}' >/dev/null
    sleep 12
  fi
  aws iam put-role-policy --role-name $ROLE --policy-name logs --policy-document \
    '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["logs:CreateLogStream","logs:CreateLogGroup","logs:DescribeLogGroups","logs:PutLogEvents"],"Resource":"*"}]}'
  ROLE_ARN=arn:aws:iam::$ACCOUNT:role/$ROLE
fi

aws amplify update-app --app-id "$APP" --platform WEB_COMPUTE --iam-service-role-arn "$ROLE_ARN" \
  --environment-variables "$(envs '. + {APNEYY_ON_DEMAND: "1"}')" >/dev/null
if ! build; then
  # So the next ordinary build doesn't fail the same way.
  aws amplify update-app --app-id "$APP" --platform WEB --environment-variables "$(envs 'del(.APNEYY_ON_DEMAND)')" >/dev/null
  echo "Settings put back. Please send the lines above back."
  exit 1
fi
set_rules "$PAGES"
sleep 20

# Check it: every kind of page, one made by the build and one made now.
BAD=0
check() { # path, expected status, text that must be in it
  CODE=$(curl -s -m 40 -o "$TMP/page" -w '%{http_code}' "$HOST$1" || true)
  if [ "$CODE" = "$2" ] && grep -q "$3" "$TMP/page"; then echo "  ok   $1"; else echo "  BAD  $1 (answered $CODE)"; BAD=1; fi
}
curl -s -m 60 "$HOST/sitemap-businesses.xml" | grep -o '/business/[^<]*' > "$TMP/listings" || true
echo "Checking $HOST"
check / 200 'rel="canonical"'
check /about/ 200 'rel="canonical"'
check /category/restaurant/ 200 'rel="canonical"'
check /city/ny/new-york/ 200 'rel="canonical"'
check /data/home.json 200 total
check /img/cat/restaurant-960.webp 200 WEBP
check /business/no-such-listing/ 404 app-root
N=$(wc -l < "$TMP/listings")
[ "$N" -gt 0 ] || { echo "  BAD  the list of listings is empty"; BAD=1; }
for i in 1 2 3 4 5 6 7 8; do
  P=$(sed -n "$((N * i / 9 + 1))p" "$TMP/listings")
  [ -z "$P" ] || check "$P" 200 'addressLocality'
done

if [ $BAD = 1 ]; then
  echo
  echo "Something is not right. Please send the lines above back."
  echo "To go back to how it was:  bash $0 off${2:+ $2}"
  exit 1
fi
echo
echo "ALL GOOD: $HOST makes pages on demand now."
