#!/bin/sh
# Fork (Conansgithub/orca): ship phone UI changes (mobile/src) to the running desktop without restarting it.
# The desktop serves userData/mobile-web-override when present; phones load it on their next page open.
# shortcut: page-only changes; anything in src/main or the bridge contract still needs fork-build-mac.sh and a restart.
set -eu
cd "$(dirname "$0")/../../../.."
node config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs
DEST="$HOME/Library/Application Support/orca/mobile-web-override"
mkdir -p "$DEST"
# New hashed assets first, then the manifest in one rename, then drop what the old build left.
rsync -a --exclude manifest.json out/mobile-web/ "$DEST/"
cp out/mobile-web/manifest.json "$DEST/.manifest.json.next"
mv "$DEST/.manifest.json.next" "$DEST/manifest.json"
rsync -a --delete out/mobile-web/ "$DEST/"
echo "hot-swapped $(node -p "require('./out/mobile-web/manifest.json').buildId") into $DEST"
