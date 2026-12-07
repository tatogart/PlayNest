#!/usr/bin/env bash
# Initial installation on Ubuntu 24.04 with Node.js 24 already installed.
set -euo pipefail
umask 022
[[ ${EUID} -eq 0 ]] || { echo 'Run this installer as root.' >&2; exit 1; }
command -v node >/dev/null || { echo 'Node.js 24 is required first.' >&2; exit 1; }
node -e 'if (+process.versions.node.split(".")[0] !== 24) process.exit(1)' || { echo 'Node.js 24 is required.' >&2; exit 1; }
exec 9>/run/lock/playnest-install.lock
flock -n 9 || { echo "Another installation is running." >&2; exit 1; }
work=$(mktemp -d /tmp/playnest-install.XXXXXX)
trap 'rm -rf "$work"' EXIT
repo=tatogart/PlayNest
curl --fail --silent --show-error --location --max-time 60 "https://api.github.com/repos/$repo/releases/latest" -o "$work/release-api.json"
node --input-type=module - "$work" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
const dir=process.argv[2];
const r=JSON.parse(readFileSync(dir+'/release-api.json','utf8'));
if(r.draft || r.prerelease || !/^v\d+\.\d+\.\d+$/.test(r.tag_name)) throw Error('No approved installation release');
const urls=['playnest.tar.gz','SHA256SUMS'].map(name=>{
 const url=r.assets.find(a=>a.name===name)?.browser_download_url;
 if(!url?.startsWith(`https://github.com/tatogart/PlayNest/releases/download/${r.tag_name}/`)) throw Error('Release asset missing');
 return url;
});
writeFileSync(dir+'/urls',urls.join('\n')+'\n');
writeFileSync(dir+'/tag',r.tag_name);
JS
mapfile -t urls < "$work/urls"
curl --fail --silent --show-error --location --max-time 120 --max-filesize 104857600 "${urls[0]}" -o "$work/playnest.tar.gz"
curl --fail --silent --show-error --location --max-time 60 --max-filesize 4096 "${urls[1]}" -o "$work/SHA256SUMS"
node --input-type=module - "$work" <<'JS'
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=process.argv[2],sum=readFileSync(dir+'/SHA256SUMS','utf8').split('\n').find(s=>/^[a-f0-9]{64}  playnest\.tar\.gz$/.test(s));
if(!sum || createHash('sha256').update(readFileSync(dir+'/playnest.tar.gz')).digest('hex')!==sum.slice(0,64)) throw Error('Release checksum mismatch');
JS
tar -tzf "$work/playnest.tar.gz" > "$work/names"
tar -tvzf "$work/playnest.tar.gz" > "$work/listing"
node --input-type=module - "$work" <<'JS'
import {readFileSync} from 'node:fs';
const dir=process.argv[2],names=readFileSync(dir+'/names','utf8').trim().split('\n'),lines=readFileSync(dir+'/listing','utf8').trim().split('\n');
if(names.length>20000 || names.some(n=>n.startsWith('/') || n.split('/').includes('..') || !/^[a-zA-Z0-9_./@-]+$/.test(n))) throw Error('Unsafe archive');
if(lines.some(l=>!['-','d'].includes(l[0])) || lines.reduce((s,l)=>s+Number(l.trim().split(/\s+/)[2]),0)>262144000) throw Error('Unsafe or oversized archive');
JS
mkdir "$work/package"
tar -xzf "$work/playnest.tar.gz" --no-same-owner --no-same-permissions -C "$work/package"
node "$work/package/deploy/install.mjs" --release-dir "$work/package" --tag "$(cat "$work/tag")" "$@"
