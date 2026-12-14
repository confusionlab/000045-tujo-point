# Tutu ScreenTime

Minimal macOS background utility to enforce Steam-game breaks outside of Apple's Screen Time.

## Behavior

- Tracks active play time only while a Steam game is the frontmost app.
- At 18 minutes, blocks game interaction with a full-screen break overlay while leaving game networking and uploads running.
- Shows a black full-screen overlay only on the detected Geometry Dash display/Space with text: `look out the window`.
- Enforces the daily remaining time reported by Convex without local point purchase controls.
- No timer, progress bar, or skip controls.
- Ends break after 2 minutes, or immediately if the game quits.
- Resets play timer after each break end.
- Break enforcement runs independently of backend requests, including while offline.

## Install

```bash
./scripts/install.sh
```

This builds and installs:

- Binary: `~/Library/Application Support/TutuScreenTime/bin/tutu-screentime`
- LaunchAgent: `~/Library/LaunchAgents/com.tutu.screentime.agent.plist`

## Uninstall

```bash
./scripts/uninstall.sh
```

## Notes

- The app targets macOS 15+.
- You may need to grant permissions in System Settings (if macOS prompts) for consistent frontmost-window detection, overlay behavior.
