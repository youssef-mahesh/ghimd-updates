# How Ghimd updates work

## The shape

Two static things, both free and both reachable without an account:

1. **The manifest** - one small JSON file at a fixed address, replaced on every release.
2. **The image** - the artifact the manifest names, on a GitHub release.

A machine asks for one URL, verifies it, and downloads what the manifest says. There is no server to keep running, no database, no key to rotate on the host, and nothing that can start billing.

```
https://youssef-mahesh.github.io/ghimd-updates/v1/stable.json
https://youssef-mahesh.github.io/ghimd-updates/v1/stable.json.sig
https://youssef-mahesh.github.io/ghimd-updates/keys/update.raw
```

The manifest's artifact `url` points at a release asset:

```
https://github.com/youssef-mahesh/ghimd-updates/releases/download/v<version>/<file>
```

## Why this shape

- **Free with no card.** GitHub Pages and GitHub Releases are both on GitHub Free. Cloudflare's R2 was the obvious home for the images and it is ruled out: turning R2 on requires a payment method on the account, free tier or not.
- **No server to babysit.** A file that is replaced is easier to trust than a service that has to stay up. Nothing here needs a process, a database or a certificate of ours.
- **The address is the contract.** The manifest URL never changes, so the updater in the system never has to learn a new one. Changing hosts later means writing a new manifest, not shipping a new client.
- **Bandwidth is not our problem.** GitHub states it does not limit the total size of release binaries or the bandwidth used to deliver them. Pages serves the manifest, which is a few hundred bytes.

## What the client does

1. `GET` the manifest and its signature. Both are tiny.
2. Verify the ed25519 signature over the **exact bytes** of the manifest, before parsing it. A manifest that fails is discarded; a parse error on unverified bytes is how signed-update systems get broken.
3. Compare `version` with the running one. If it is not newer, stop.
4. Check the artifact entry matches this machine (`arch`, `format`).
5. `GET` the artifact, then check `size` and `sha256` before using it.
6. Write the image where the boot path can pick it up, keeping the previous one until the new one boots.

`tools/verify-update.mjs` is steps 1 to 5 as a reference implementation. The in-system updater must behave the same way, and the shared test is the same file plus a bad-signature case and a truncated-artifact case.

## Manifest schema, version 1

```json
{
  "schema": 1,
  "product": "ghimd",
  "channel": "stable",
  "version": "0.1.0",
  "released_at": "2026-12-30T12:00:00Z",
  "notes_url": "https://github.com/youssef-mahesh/ghimd-updates/releases/tag/v0.1.0",
  "key_id": "3f2c9a1b7d4e5f60",
  "artifacts": [
    {
      "name": "ghimd-0.1.0-x86_64.img",
      "arch": "x86_64",
      "format": "img",
      "url": "https://github.com/youssef-mahesh/ghimd-updates/releases/download/v0.1.0/ghimd-0.1.0-x86_64.img",
      "size": 73400320,
      "sha256": "…"
    }
  ]
}
```

`key_id` is the first 16 hex characters of the sha256 of the raw public key. It exists so a client that ships with more than one trusted key knows which one signed.

`schema` is 1. Any change that would make an older client misread the file bumps it, and an older client refuses a schema it does not know rather than guessing.

## Limits that apply

| Thing | Limit | What happens at it |
| --- | --- | --- |
| One release asset | 2 GiB (GitHub Free, Git LFS file limit) | upload is refused; split the image or use a bigger plan |
| Files inside the repository itself | 100 MiB, 50 MiB is warned | do not put images in the tree; they go on releases |
| Pages site size | 1 GB | the manifest is a few hundred bytes, so this is not reachable |
| Pages bandwidth | 100 GB a month, soft | serving stops if it is badly exceeded; the manifest is tiny, the images come from releases |
| Pages builds | 10 an hour, soft | the publish script pushes once per release |
| Release download bandwidth | not limited by GitHub's stated policy | - |
| Pages caching | `Cache-Control: max-age=600` | a device may see a new manifest up to ten minutes late |

## What costs money

Nothing, and nothing can. There is no payment method on the account, so no GitHub product here can bill: GitHub Free and GitHub Pages for a public repository have no paid overage, and release bandwidth is not metered. The only failure mode is a limit being hit, which stops a download or a publish, not a charge.

The one place a cost could appear is a host added later on a paid tier. Cloudflare Workers and Pages on the free plan cannot bill either, but R2 can, because R2 is pay-as-you-go with an allowance rather than a hard-capped free plan. That is why R2 is not part of this.

## Still missing

- **A second host.** One host is one point of failure. Cloudflare Workers or Pages in front of this, with the same manifest, is the intended addition. It needs the Cloudflare account's login to work, which it currently does not.
- **A staging channel.** `docs/v1/` can hold `stable.json` and `beta.json` at once; the publisher already takes `CHANNEL`. Nothing publishes to beta yet.
- **Delta updates.** Every update ships a whole image. For a 70 MB image on a metered connection that is wasteful; a block-level diff is the next real step, not a cosmetic one.
- **Key rotation.** One key signs today. Rotation means shipping a second public key in `docs/keys/` and adding it to the client's trust set before the old one signs anything else.
- **Automation.** Publishing is a script run by hand. A GitHub Actions workflow on a tag would remove the hand, but the signing key would then have to live in a repository secret instead of the vault, which is a decision about where the key lives, not a technical one.

## What was measured, 30 December 2026

Against the live endpoints, from a machine with no GitHub account and no token:

- `GET /v1/stable.json` -> 200, `application/json`, 631 bytes; `GET /v1/stable.json.sig` -> 200, 89 bytes; `GET /keys/update.raw` -> 200, 44 bytes.
- Signature verified against the published public key, key id `e867b5c8fd974a2d`.
- Artifact downloaded from the release URL, 65536 bytes, sha256 `d194663ddf06f8489180e19ea01a6464fcfe349020a18bacf010b4f1d8c90446`, matching the manifest.
- One byte changed in the manifest after signing -> refused, "SIGNATURE INVALID".
- A manifest honestly signed but with a wrong `size` -> refused at the size check.
- One byte flipped in the artifact, size unchanged -> refused at the sha256 check.
- An unusable public key -> refused before any network read.
