#!/usr/bin/env node
// Builds and signs Ghimd's update manifest.
//
//   node tools/build-manifest.mjs \
//     --channel stable --version 0.1.0 \
//     --released-at 2026-12-30T12:00:00Z \
//     --base-url https://github.com/OWNER/REPO/releases/download/v0.1.0 \
//     --notes-url https://github.com/OWNER/REPO/releases/tag/v0.1.0 \
//     --key-file /path/to/ed25519-pkcs8.b64 \
//     --out docs/v1 \
//     --artifact ghimd-0.1.0-x86_64.img=/path/to/image.img:x86_64:img
//
// Writes <out>/<channel>.json and <out>/<channel>.json.sig.
// The signature is ed25519 over the exact bytes of the JSON file, so a client
// verifies the bytes first and parses them second.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const argv = process.argv.slice(2);
const flags = {};
const artifacts = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--artifact') { artifacts.push(argv[++i]); continue; }
  if (a.startsWith('--')) { flags[a.slice(2)] = argv[++i]; continue; }
  throw new Error('unexpected argument: ' + a);
}
for (const need of ['channel', 'version', 'released-at', 'base-url', 'key-file', 'out']) {
  if (!flags[need]) throw new Error('missing --' + need);
}
if (artifacts.length === 0) throw new Error('at least one --artifact is required');

const privB64 = fs.readFileSync(flags['key-file'], 'utf8').trim();
const privateKey = crypto.createPrivateKey({ key: Buffer.from(privB64, 'base64'), format: 'der', type: 'pkcs8' });
const spki = crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' });
const rawPub = spki.subarray(spki.length - 32);
const keyId = crypto.createHash('sha256').update(rawPub).digest('hex').slice(0, 16);

const base = flags['base-url'].replace(/\/+$/, '');
const entries = artifacts.map((spec) => {
  const eq = spec.indexOf('=');
  const name = spec.slice(0, eq);
  const [file, arch = 'x86_64', format = 'img'] = spec.slice(eq + 1).split(':');
  const bytes = fs.readFileSync(file);
  return {
    name,
    arch,
    format,
    url: base + '/' + name,
    size: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  };
});

const manifest = {
  schema: 1,
  product: 'ghimd',
  channel: flags.channel,
  version: flags.version,
  released_at: flags['released-at'],
  notes_url: flags['notes-url'] || null,
  key_id: keyId,
  artifacts: entries,
};

const body = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
const sig = crypto.sign(null, body, privateKey).toString('base64');

const outDir = flags.out;
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, flags.channel + '.json'), body);
fs.writeFileSync(path.join(outDir, flags.channel + '.json.sig'), sig + '\n');

console.log(JSON.stringify({ channel: manifest.channel, version: manifest.version, key_id: keyId, artifacts: entries.map((e) => ({ name: e.name, size: e.size, sha256: e.sha256 })) }, null, 2));
