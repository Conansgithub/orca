#!/bin/sh
# Fork (Conansgithub/orca): build an arm64 Orca.app signed with the local "Orca Fork Local Signing" identity.
# FULL=0 only re-packages the existing out/ (after a full build of the same commit).
set -eu
cd "$(dirname "$0")/../../../.."
export CSC_NAME="${CSC_NAME:-Orca Fork Local Signing}"
# Older Node lacks node:sqlite in builtinModules, so packaging rejects the main bundle only at the very end.
node -e 'if (+process.versions.node.split(".")[0] < 24) { console.error("fork-build-mac.sh needs Node 24, found " + process.version); process.exit(1) }'
if [ "${FULL:-1}" = 1 ]; then
  pnpm run build:desktop
  pnpm run build:native
  # beforePack builds orca-sidecar as optional and quietly ships the Node watcher if cargo fails; fail here instead.
  node config/scripts/native-build/build-orca-sidecar.mjs
  pnpm run ensure:electron-runtime
fi
IDENTITY=$(node --input-type=module -e "import { getLocalBuildIdentity } from './config/scripts/desktop-distribution/macos/build-mac-local.mjs'; const i = getLocalBuildIdentity(); console.log(i.commit + ' ' + i.version)")
export ORCA_BUILD_COMMIT="${IDENTITY%% *}"
# The -local. suffix is what keeps the fork's updater from offering the official release.
export ORCA_LOCAL_BUILD_VERSION="${IDENTITY#* }"
# Upstream's --mac also packages x64, whose native variants this arm64 machine does not install.
pnpm exec electron-builder --config config/electron-builder.config.cjs --mac dir --arm64
test -x dist/mac-arm64/Orca.app/Contents/Resources/bin/orca-sidecar || { echo "orca-sidecar missing from Orca.app" >&2; exit 1; }
node -e "const a=require('@electron/asar');const v=JSON.parse(a.extractFile('dist/mac-arm64/Orca.app/Contents/Resources/app.asar','package.json')).version;if(!v.includes('-local.'))throw new Error('version not stamped: '+v);console.log('built dist/mac-arm64/Orca.app '+v)"
