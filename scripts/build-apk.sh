#!/usr/bin/env bash
# Build and sign the Android release APK. The signing key never lives in this repo.
set -euo pipefail

: "${WAYPOINT_KEYSTORE:?path to the release keystore (.jks)}"
: "${WAYPOINT_KEY_ALIAS:?key alias inside the keystore}"
: "${WAYPOINT_KEYSTORE_PASSWORD_FILE:?file holding the keystore password}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
VERSION="$(node -p "require('$ROOT/apps/mobile/app.json').expo.version")"

cd "$ROOT"
npm test
npm run typecheck

cd apps/mobile
CI=1 npx expo prebuild -p android --clean
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
(cd android && ./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a)

mkdir -p "$ROOT/dist-apk"
OUT="$ROOT/dist-apk/waypoint-$VERSION.apk"
WAYPOINT_KS_PW="$(cat "$WAYPOINT_KEYSTORE_PASSWORD_FILE")" "$BT/apksigner" sign \
  --ks "$WAYPOINT_KEYSTORE" --ks-key-alias "$WAYPOINT_KEY_ALIAS" --ks-pass env:WAYPOINT_KS_PW \
  --out "$OUT" android/app/build/outputs/apk/release/app-release.apk
rm -f "$OUT.idsig"
"$BT/apksigner" verify "$OUT"
echo "Signed: $OUT"
