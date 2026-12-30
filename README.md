# ghimd-updates

Release artifacts and the signed update manifest for **Ghimd** (غِمد), the system whose kernel is Lubb.

This repository holds no source code. It exists so a Ghimd machine can answer one question with no account, no token and no paid service:

> What is the newest version, where is its image, and is it really ours?

## What is here

| Path | What it is |
| --- | --- |
| `docs/v1/stable.json` | the current stable manifest, served by GitHub Pages |
| `docs/v1/stable.json.sig` | ed25519 signature over the exact bytes of that file |
| `docs/keys/update.raw` | the public key: 32 raw bytes, base64, one line |
| `docs/keys/update.pub` | the same key as SPKI DER, for tools that want a normal public key file |
| `tools/build-manifest.mjs` | hashes the artifact, writes the manifest, signs it |
| `tools/publish-release.sh` | uploads an artifact to a release, rebuilds the manifest, pushes |
| `tools/verify-update.mjs` | reference verifier: the behaviour the in-system updater must reproduce |
| `docs/UPDATES.md` | the design, the limits, the costs and what is still missing |

## Publish a release

```sh
GH_TOKEN=... REPO=youssef-mahesh/ghimd-updates \
KEY_FILE=/path/to/signing-key \
tools/publish-release.sh 0.1.0 ./ghimd-0.1.0-x86_64.img notes.md
```

The signing key is not in this repository. It lives in the vault under the name **Ghimd update signing key**; `tools vault write-file --name "Ghimd update signing key" --key password` puts it at a private path for the length of one command.

## Check a manifest

```sh
node tools/verify-update.mjs \
  --manifest https://youssef-mahesh.github.io/ghimd-updates/v1/stable.json \
  --pubkey docs/keys/update.raw
```

Add `--download /tmp/ghimd-dl` to also fetch the image and check its size and sha256.
