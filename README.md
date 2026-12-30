ghimd-updates

Update channel for Ghimd, an operating system written from scratch in Rust.

This repository contains no system source code. It contains the release plumbing only:

- docs/v1/stable.json - the manifest a Ghimd system reads to find the current version
- docs/v1/stable.json.sig - detached ed25519 signature over that manifest
- docs/keys/update.raw - the public key that verifies it
- tools/ - the reference verifier and the publish script

Artifacts are published as GitHub Releases. The manifest URL never changes; publishing a release replaces the file behind it.

## How an update is checked

1. Fetch the manifest and its signature.
2. Verify the signature against the public key, before parsing the manifest.
3. Compare version, architecture and format with the running system.
4. Download the artifact and check its size and sha256.
5. Apply.

A manifest that fails any step is discarded. Nothing unsigned is applied.

## Status

Pre-release. The only artifact published so far is a dummy file used to prove the channel works end to end. It is not a build of the system.
