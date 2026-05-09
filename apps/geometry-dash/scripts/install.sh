#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

APP_SUPPORT_DIR="$HOME/Library/Application Support/TutuScreenTime"
BIN_DIR="$APP_SUPPORT_DIR/bin"
LOG_DIR="$APP_SUPPORT_DIR/logs"
INSTALLED_BIN="$BIN_DIR/tutu-screentime"
RESOURCE_BUNDLE_NAME="tutu-screentime_TutuScreenTimeCore.bundle"
BUILT_RESOURCE_BUNDLE="$ROOT_DIR/.build/release/$RESOURCE_BUNDLE_NAME"
INSTALLED_RESOURCE_BUNDLE="$BIN_DIR/$RESOURCE_BUNDLE_NAME"

LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
PLIST_PATH="$LAUNCH_AGENTS_DIR/com.tutu.screentime.agent.plist"
LABEL="com.tutu.screentime.agent"

mkdir -p "$BIN_DIR" "$LOG_DIR" "$LAUNCH_AGENTS_DIR"

echo "Building release binary..."
cd "$ROOT_DIR"
swift build -c release --product tutu-screentime

echo "Installing binary to $INSTALLED_BIN"
cp "$ROOT_DIR/.build/release/tutu-screentime" "$INSTALLED_BIN"
chmod +x "$INSTALLED_BIN"

SIGNING_IDENTITY="${TUJO_CODESIGN_IDENTITY:-}"
if [ -z "$SIGNING_IDENTITY" ]; then
  SIGNING_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null \
    | sed -n 's/.*"\(Apple Development:.*\)"/\1/p' \
    | head -n 1)"
fi

if [ -n "$SIGNING_IDENTITY" ]; then
  echo "Signing binary with $SIGNING_IDENTITY"
  codesign --force --sign "$SIGNING_IDENTITY" --timestamp=none "$INSTALLED_BIN"
else
  echo "No Apple Development signing identity found; leaving binary ad-hoc signed."
fi

echo "Installing resources to $INSTALLED_RESOURCE_BUNDLE"
rm -rf "$INSTALLED_RESOURCE_BUNDLE"
cp -R "$BUILT_RESOURCE_BUNDLE" "$INSTALLED_RESOURCE_BUNDLE"

echo "Writing LaunchAgent plist..."
cat >"$PLIST_PATH" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$INSTALLED_BIN</string>
    </array>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <true/>
    <key>StandardOutPath</key>
    <string>$LOG_DIR/stdout.log</string>
    <key>StandardErrorPath</key>
    <string>$LOG_DIR/stderr.log</string>
</dict>
</plist>
PLIST

echo "Reloading LaunchAgent..."
launchctl bootout "gui/$UID/$LABEL" >/dev/null 2>&1 || true
launchctl bootout "gui/$UID" "$PLIST_PATH" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$UID" "$PLIST_PATH"
launchctl kickstart -k "gui/$UID/$LABEL"

echo "Installed and started."
echo "Logs:"
echo "  $LOG_DIR/stdout.log"
echo "  $LOG_DIR/stderr.log"
