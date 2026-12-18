#!/usr/bin/env bash
set -uo pipefail
base=http://127.0.0.1:3105
compose() { scripts/docker.sh compose -p cho-may-dev -f infra/compose.dev.yml "$@"; }
sql() { node --env-file=.env.example -e "const pg=require('pg');const c=new pg.Client({connectionString:process.env.DATABASE_URL});c.connect().then(()=>c.query(process.argv[1])).then((r)=>{console.log(JSON.stringify(r.rows??r.command));return c.end()}).catch((e)=>{console.log('ERR '+e.message);process.exit(1)})" "$1"; }
statements() { compose logs --no-log-prefix --since "$1" db 2>&1 | grep -cE 'LOG:  (statement|execute)' || true; }
say() { echo; echo "## $*"; }

say "1. Addresses carry the language"
for lang in 'vi-VN,vi;q=0.9,en;q=0.8' 'en-US,en;q=0.9' 'fr-FR,fr;q=0.9' ''; do
  curl -s -o /dev/null -w "GET / with Accept-Language '$lang' -> %{http_code} %{redirect_url}\n" -H "Accept-Language: $lang" $base/
done
curl -s -o /dev/null -w "GET /?ref=cv -> %{http_code} %{redirect_url}\n" "$base/?ref=cv"
for path in /vi /en /fr /vi/khong-co /styleguide /healthz /api/ready; do
  curl -s -o /dev/null -w "GET $path -> %{http_code}\n" $base$path
done
for lang in vi en; do
  curl -s $base/$lang -o /tmp/cho-may-pr5/$lang.html
  echo "/$lang: $(grep -o '<html lang="[a-z]*"' /tmp/cho-may-pr5/$lang.html), $(grep -o "href=\"/$lang/p/[^\"]*\"" /tmp/cho-may-pr5/$lang.html | sort -u | wc -l) product links, $(grep -o "href=\"/$lang/c/[^\"]*\"" /tmp/cho-may-pr5/$lang.html | sort -u | wc -l) category links, $(grep -o '<h2 id="[a-z-]*"[^>]*>[^<]*' /tmp/cho-may-pr5/$lang.html | sed 's/.*>//' | paste -sd'|')"
done
echo "response headers of /vi:"; curl -sI $base/vi | grep -iE '^(content-security-policy|x-content-type-options|referrer-policy|strict-transport-security|cache-control|x-nextjs-cache|x-nextjs-prerender):' | sort -u
echo "hero preload: $(curl -sI $base/vi | grep -io '</hero-cho.jpg>; rel=preload; as="image"')"

say "2. A second anonymous request runs no database query"
sql "alter system set log_statement = 'all'" ; sql "select pg_reload_conf()"; sleep 2
sql "select 'control: this statement is in the log'" > /dev/null; sleep 1
start=$(date -u +%Y-%m-%dT%H:%M:%SZ); sleep 1
for n in 1 2 3; do for path in /vi /en; do curl -s -o /dev/null -w "request $n: GET $path -> %{http_code} %{size_download} bytes\n" $base$path; done; done
sleep 2
echo "statements the database logged since $start, during those six requests: $(statements "$start")"
curl -s -o /dev/null -w "GET /api/ready -> %{http_code}\n" $base/api/ready; sleep 2
echo "statements logged after one GET /api/ready (the control: logging is on): $(statements "$start")"
compose logs --no-log-prefix --since "$start" db 2>&1 | grep -E 'LOG:  (statement|execute)' | head -3

say "3. With the database stopped the home page still answers; only the readiness probe fails"
compose stop db 2>&1 | tail -1
for path in /vi /en /api/ready /healthz; do curl -s -o /dev/null -w "database stopped: GET $path -> %{http_code}\n" $base$path; done
echo "database stopped: /vi carries $(curl -s $base/vi | grep -o 'href="/vi/p/[^"]*"' | sort -u | wc -l) product links"
compose start db 2>&1 | tail -1
scripts/docker.sh compose -p cho-may-dev -f infra/compose.dev.yml up -d --wait db 2>&1 | tail -1
curl -s -o /dev/null -w "database started again: GET /api/ready -> %{http_code}\n" $base/api/ready
sql "alter system reset log_statement"; sql "select pg_reload_conf()"
