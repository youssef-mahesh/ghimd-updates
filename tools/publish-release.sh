#!/usr/bin/env bash
# Publish one Ghimd release: upload the artifact to a GitHub release, rebuild
# and sign the manifest, commit it, push.
#
#   GH_TOKEN=... REPO=youssef-mahesh/ghimd-updates \
#   KEY_FILE=/home/sandbox/.vault/ghimd-update-signing-key-xxxx/password \
#   tools/publish-release.sh 0.1.0 ./ghimd-0.1.0-x86_64.img [notes.md]
#
# The key file holds the base64 PKCS#8 ed25519 private key and comes from the
# vault:  tools vault write-file --name "Ghimd update signing key" --key password
set -euo pipefail
VERSION="${1:?usage: publish-release.sh <version> <artifact> [notes-file]}"
ARTIFACT="${2:?usage: publish-release.sh <version> <artifact> [notes-file]}"
NOTES="${3:-}"
: "${GH_TOKEN:?GH_TOKEN must be set}"
REPO="${REPO:-youssef-mahesh/ghimd-updates}"
: "${KEY_FILE:?KEY_FILE must point at the signing key}"
CHANNEL="${CHANNEL:-stable}"
TAG="v${VERSION}"
NAME="$(basename "$ARTIFACT")"
ARCH="${ARCH:-x86_64}"
FORMAT="${FORMAT:-img}"

if [ -n "$NOTES" ]; then
  gh release create "$TAG" "$ARTIFACT" --repo "$REPO" --title "Ghimd $VERSION" --notes-file "$NOTES"
else
  gh release create "$TAG" "$ARTIFACT" --repo "$REPO" --title "Ghimd $VERSION" --generate-notes
fi

BASE="https://github.com/${REPO}/releases/download/${TAG}"
node "$(dirname "$0")/build-manifest.mjs" \
  --channel "$CHANNEL" --version "$VERSION" \
  --released-at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --base-url "$BASE" --notes-url "https://github.com/${REPO}/releases/tag/${TAG}" \
  --key-file "$KEY_FILE" --out docs/v1 \
  --artifact "${NAME}=${ARTIFACT}:${ARCH}:${FORMAT}"

git add docs/v1
git commit -m "manifest: ${CHANNEL} ${VERSION}" || echo "nothing to commit"
git push
echo "published ${TAG}: ${BASE}/${NAME}"
