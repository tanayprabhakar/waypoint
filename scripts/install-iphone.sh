#!/usr/bin/env bash
# Install Waypoint on an iPhone connected by cable, using a free Apple account.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Xcode is needed. Install it from the Mac App Store, open it once, then run:"
  echo "  sudo xcode-select -s /Applications/Xcode.app"
  exit 1
fi

# Free Apple accounts need an app id nobody else has registered, so make a personal one.
ME="$(whoami | tr -cd 'a-z0-9')"
export WAYPOINT_IOS_BUNDLE_ID="${WAYPOINT_IOS_BUNDLE_ID:-app.waypoint.planner.${ME:-me}}"
echo "Installing as $WAYPOINT_IOS_BUNDLE_ID"

cd "$ROOT"
[ -d node_modules ] || npm install
cd apps/mobile
CI=1 npx expo prebuild -p ios --clean
npx expo run:ios --device --configuration Release
