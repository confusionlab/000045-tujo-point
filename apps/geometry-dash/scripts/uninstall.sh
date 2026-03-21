#!/usr/bin/env bash
set -euo pipefail

APP_SUPPORT_DIR="$HOME/Library/Application Support/TutuScreenTime"
BIN_PATH="$APP_SUPPORT_DIR/bin/tutu-screentime"
RESOURCE_BUNDLE_PATH="$APP_SUPPORT_DIR/bin/tutu-screentime_TutuScreenTimeCore.bundle"
LOG_DIR="$APP_SUPPORT_DIR/logs"
LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
PLIST_PATH="$LAUNCH_AGENTS_DIR/com.tutu.screentime.agent.plist"
LABEL="com.tutu.screentime.agent"

echo "Stopping LaunchAgent..."
launchctl bootout "gui/$UID/$LABEL" >/dev/null 2>&1 || true
launchctl bootout "gui/$UID" "$PLIST_PATH" >/dev/null 2>&1 || true

echo "Removing installed files..."
rm -f "$PLIST_PATH"
rm -f "$BIN_PATH"
rm -rf "$RESOURCE_BUNDLE_PATH"

if [ -d "$LOG_DIR" ]; then
    rm -f "$LOG_DIR/stdout.log" "$LOG_DIR/stderr.log"
fi

echo "Uninstalled."
