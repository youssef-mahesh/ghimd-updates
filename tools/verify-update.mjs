#!/usr/bin/env node
// Reference verifier for a Ghimd update manifest. This is the behaviour the
// in-system updater has to reproduce: verify the signature over the exact
// manifest bytes, then check the artifact's size and sha256 before using it.
//
//   node tools/verify-update.mjs --manifest docs/v1/stable.json --pubkey docs/keys/update.raw
//   node tools/verify-update.mjs --manifest https://youssef-mahesh.github.io/ghimd-updates/v1/stable.json \
//        --pubkey docs/keys/update.raw --download /tmp/ghimd-dl
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const flags = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) { flags[argv[i].slice(2)] = argv[++i]; continue; }
  throw new Error('unexpected argument: ' + argv[i]);
}
if (!flags.manifest || !flags.pubkey) throw new Error('usage: --manifest <url|file> --pubkey <file> [--download <dir>]');

async function getBytes(loc) {
  if (/^https?:\/\//.test(loc)) {
    const r = await fetch(loc, { redirect: 'follow' });
    if (!r.ok) throw new Error(`${loc} -> HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  }
  if (loc.startsWith('file://')) loc = decodeURIComponent(new URL(loc).pathname);
  return fs.readFileSync(loc);
}

const pubB64 = fs.readFileSync(flags.pubkey, 'utf8').trim();
const pubRaw = Buffer.from(pubB64, 'base64');
const spkiDer = pubRaw.length === 32
  ? Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pubRaw])
  : pubRaw;
let publicKey;
try {
  publicKey = crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
} catch (e) {
  console.error('public key is not a usable ed25519 key: ' + e.message);
  process.exit(2);
}

const body = await getBytes(flags.manifest);
const sig = Buffer.from((await getBytes(flags.manifest + '.sig')).toString('utf8').trim(), 'base64');
if (!crypto.verify(null, body, publicKey, sig)) {
  console.error('SIGNATURE INVALID - refusing this manifest');
  process.exit(2);
}

const m = JSON.parse(body.toString('utf8'));
const keyId = crypto.createHash('sha256').update(pubRaw.length === 32 ? pubRaw : spkiDer.subarray(spkiDer.length - 32)).digest('hex').slice(0, 16);
if (m.key_id && m.key_id !== keyId) {
  console.error(`key id mismatch: manifest says ${m.key_id}, key is ${keyId}`);
  process.exit(3);
}
console.log(`signature ok: ${m.product} ${m.channel} ${m.version} (key ${keyId}, released ${m.released_at})`);

for (const a of m.artifacts) {
  console.log(`artifact ${a.name} ${a.arch}/${a.format} ${a.size} bytes sha256=${a.sha256}`);
  if (!flags.download) continue;
  fs.mkdirSync(flags.download, { recursive: true });
  const bytes = await getBytes(a.url);
  const digest = crypto.createHash('sha256').update(bytes).digest('hex');
  if (bytes.length !== a.size) { console.error(`SIZE MISMATCH ${a.name}: got ${bytes.length}, manifest says ${a.size}`); process.exit(4); }
  if (digest !== a.sha256) { console.error(`SHA256 MISMATCH ${a.name}`); process.exit(5); }
  const dest = path.join(flags.download, a.name);
  fs.writeFileSync(dest, bytes);
  console.log(`  downloaded and verified -> ${dest}`);
}
