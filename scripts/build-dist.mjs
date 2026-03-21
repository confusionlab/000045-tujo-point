import { spawn } from "node:child_process";
import { cp, chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");
const geometryPackageName = "TuJoPoint Geometry Dash";
const extensionPackageName = "TuJoPoint YouTube Extension";
const geometryResourceBundleName = "tutu-screentime_TutuScreenTimeCore.bundle";

const env = {
  ...process.env,
  ...(await loadEnvFile(path.join(rootDir, ".env.local"))),
};

const convexSiteUrl =
  env.PRODUCTION_CONVEX_SITE_URL ||
  env.TUJO_POINT_CONVEX_SITE_URL ||
  env.CONVEX_SITE_URL ||
  "";

if (!convexSiteUrl) {
  throw new Error(
    "Missing CONVEX_SITE_URL in root .env.local. Add your production Convex site URL and run the build again.",
  );
}

assertHttpUrl(convexSiteUrl, "CONVEX_SITE_URL");

const fallbackDailyMinutes = readPositiveInt(env.FALLBACK_DAILY_MINUTES, 60);
const usageBucketSeconds = readPositiveInt(env.USAGE_BUCKET_SECONDS, 15);
const defaultExtensionCostPoints = readPositiveInt(
  env.DEFAULT_EXTENSION_COST_POINTS,
  5,
);
const defaultExtensionMinutes = readPositiveInt(
  env.DEFAULT_EXTENSION_MINUTES,
  15,
);

await rm(distDir, { force: true, recursive: true });
await mkdir(distDir, { recursive: true });

console.log("Packaging Geometry Dash installer...");
const geometryBinaryPath = await buildGeometryDashBinary();
await packageGeometryDash(geometryBinaryPath);

console.log("Packaging YouTube extension...");
await packageYouTubeExtension();

await writeFile(
  path.join(distDir, "README.md"),
  buildReleaseReadme({
    convexSiteUrl,
    geometryPackageName,
    extensionPackageName,
  }),
  "utf8",
);

console.log("");
console.log(`Done. Release artifacts are in ${distDir}`);
console.log(`- ${path.join(distDir, geometryPackageName)}`);
console.log(`- ${path.join(distDir, `${geometryPackageName}.zip`)}`);
console.log(`- ${path.join(distDir, extensionPackageName)}`);
console.log(`- ${path.join(distDir, `${extensionPackageName}.zip`)}`);

async function packageGeometryDash(binaryPath) {
  const packageDir = path.join(distDir, geometryPackageName);
  await mkdir(packageDir, { recursive: true });

  await cp(binaryPath, path.join(packageDir, "tutu-screentime"));
  await chmod(path.join(packageDir, "tutu-screentime"), 0o755);

  const resourceBundlePath = path.join(
    path.dirname(binaryPath),
    geometryResourceBundleName,
  );
  if (!existsSync(resourceBundlePath)) {
    throw new Error(`Expected resource bundle at ${resourceBundlePath}`);
  }
  await cp(
    resourceBundlePath,
    path.join(packageDir, geometryResourceBundleName),
    { recursive: true },
  );

  await writeFile(
    path.join(packageDir, "config.json"),
    JSON.stringify(
      {
        convexSiteUrl,
        fallbackDailyMinutes,
        usageBucketSeconds,
      },
      null,
      2,
    ),
    "utf8",
  );

  await writeFile(
    path.join(packageDir, "Install TuJoPoint Geometry Dash.command"),
    buildGeometryInstallScript(),
    "utf8",
  );
  await chmod(
    path.join(packageDir, "Install TuJoPoint Geometry Dash.command"),
    0o755,
  );

  await writeFile(
    path.join(packageDir, "Uninstall TuJoPoint Geometry Dash.command"),
    buildGeometryUninstallScript(),
    "utf8",
  );
  await chmod(
    path.join(packageDir, "Uninstall TuJoPoint Geometry Dash.command"),
    0o755,
  );

  await writeFile(
    path.join(packageDir, "README.md"),
    [
      "# TuJoPoint Geometry Dash",
      "",
      "1. Double-click `Install TuJoPoint Geometry Dash.command`.",
      "2. If macOS blocks it, right-click it and choose Open once.",
      "3. The installer copies the prebuilt app, writes the config, and starts the LaunchAgent.",
      "",
      "Logs:",
      "- `~/Library/Application Support/TutuScreenTime/logs/stdout.log`",
      "- `~/Library/Application Support/TutuScreenTime/logs/stderr.log`",
      "",
      "Detection note:",
      "- The current detector matches Steam games generally. On Tutu's Mac that effectively means Geometry Dash if that's the only Steam game in use.",
      "",
    ].join("\n"),
    "utf8",
  );

  await zipDirectory(packageDir, path.join(distDir, `${geometryPackageName}.zip`));
}

async function packageYouTubeExtension() {
  const sourceDir = path.join(rootDir, "apps", "youtube-extension", "extension");
  const packageDir = path.join(distDir, extensionPackageName);
  await cp(sourceDir, packageDir, { recursive: true });

  await writeFile(
    path.join(packageDir, "config.js"),
    [
      "globalThis.__TUJO_POINT_CONFIG__ = {",
      `  convexSiteUrl: ${JSON.stringify(convexSiteUrl)},`,
      `  fallbackDailyMinutes: ${fallbackDailyMinutes},`,
      `  usageBucketSeconds: ${usageBucketSeconds},`,
      `  defaultExtensionCostPoints: ${defaultExtensionCostPoints},`,
      `  defaultExtensionMinutes: ${defaultExtensionMinutes}`,
      "};",
      "",
    ].join("\n"),
    "utf8",
  );

  await writeFile(
    path.join(packageDir, "README.md"),
    [
      "# TuJoPoint YouTube Extension",
      "",
      "1. Open `chrome://extensions` in Chrome.",
      "2. Turn on Developer mode.",
      "3. Click `Load unpacked`.",
      "4. Select this folder.",
      "",
      "The production Convex site URL is already baked into `config.js`.",
      "",
    ].join("\n"),
    "utf8",
  );

  await zipDirectory(packageDir, path.join(distDir, `${extensionPackageName}.zip`));
}

async function buildGeometryDashBinary() {
  const universalBuildArgs = [
    "build",
    "--package-path",
    "apps/geometry-dash",
    "-c",
    "release",
    "--arch",
    "arm64",
    "--arch",
    "x86_64",
    "--product",
    "tutu-screentime",
  ];
  const universalBinPathArgs = [
    "build",
    "--package-path",
    "apps/geometry-dash",
    "-c",
    "release",
    "--arch",
    "arm64",
    "--arch",
    "x86_64",
    "--show-bin-path",
  ];

  try {
    await run("swift", universalBuildArgs, { cwd: rootDir });
    const binDir = (await runAndCapture("swift", universalBinPathArgs, { cwd: rootDir })).trim();
    const binaryPath = path.join(binDir, "tutu-screentime");
    if (!existsSync(binaryPath)) {
      throw new Error(`Expected built binary at ${binaryPath}`);
    }
    return binaryPath;
  } catch (error) {
    console.warn(
      "Universal Geometry Dash build failed, falling back to the current Mac architecture only.",
    );
    console.warn(error instanceof Error ? error.message : String(error));
  }

  await run(
    "swift",
    [
      "build",
      "--package-path",
      "apps/geometry-dash",
      "-c",
      "release",
      "--product",
      "tutu-screentime",
    ],
    { cwd: rootDir },
  );

  const binDir = (
    await runAndCapture(
      "swift",
      [
        "build",
        "--package-path",
        "apps/geometry-dash",
        "-c",
        "release",
        "--show-bin-path",
      ],
      { cwd: rootDir },
    )
  ).trim();
  const binaryPath = path.join(binDir, "tutu-screentime");
  if (!existsSync(binaryPath)) {
    throw new Error(`Expected built binary at ${binaryPath}`);
  }
  return binaryPath;
}

async function zipDirectory(sourceDir, outputZipPath) {
  await rm(outputZipPath, { force: true });
  await run(
    "ditto",
    [
      "-c",
      "-k",
      "--sequesterRsrc",
      "--keepParent",
      path.basename(sourceDir),
      outputZipPath,
    ],
    { cwd: path.dirname(sourceDir) },
  );
}

function buildGeometryInstallScript() {
  return `#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_SUPPORT_DIR="$HOME/Library/Application Support/TutuScreenTime"
BIN_DIR="$APP_SUPPORT_DIR/bin"
LOG_DIR="$APP_SUPPORT_DIR/logs"
INSTALLED_BIN="$BIN_DIR/tutu-screentime"
RESOURCE_BUNDLE_NAME="${geometryResourceBundleName}"
INSTALLED_RESOURCE_BUNDLE="$BIN_DIR/$RESOURCE_BUNDLE_NAME"

CONFIG_DIR="$HOME/Library/Application Support/TuJoPoint"
CONFIG_PATH="$CONFIG_DIR/config.json"

LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
PLIST_PATH="$LAUNCH_AGENTS_DIR/com.tutu.screentime.agent.plist"
LABEL="com.tutu.screentime.agent"

mkdir -p "$BIN_DIR" "$LOG_DIR" "$CONFIG_DIR" "$LAUNCH_AGENTS_DIR"

cp "$SCRIPT_DIR/tutu-screentime" "$INSTALLED_BIN"
chmod +x "$INSTALLED_BIN"
rm -rf "$INSTALLED_RESOURCE_BUNDLE"
cp -R "$SCRIPT_DIR/$RESOURCE_BUNDLE_NAME" "$INSTALLED_RESOURCE_BUNDLE"
cp "$SCRIPT_DIR/config.json" "$CONFIG_PATH"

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

launchctl bootout "gui/$UID/$LABEL" >/dev/null 2>&1 || true
launchctl bootout "gui/$UID" "$PLIST_PATH" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$UID" "$PLIST_PATH"
launchctl kickstart -k "gui/$UID/$LABEL"

echo "Installed TuJoPoint Geometry Dash."
echo "Config written to $CONFIG_PATH"
echo "Logs:"
echo "  $LOG_DIR/stdout.log"
echo "  $LOG_DIR/stderr.log"
`;
}

function buildGeometryUninstallScript() {
  return `#!/usr/bin/env bash
set -euo pipefail

APP_SUPPORT_DIR="$HOME/Library/Application Support/TutuScreenTime"
BIN_PATH="$APP_SUPPORT_DIR/bin/tutu-screentime"
RESOURCE_BUNDLE_PATH="$APP_SUPPORT_DIR/bin/${geometryResourceBundleName}"
LOG_DIR="$APP_SUPPORT_DIR/logs"

LAUNCH_AGENTS_DIR="$HOME/Library/LaunchAgents"
PLIST_PATH="$LAUNCH_AGENTS_DIR/com.tutu.screentime.agent.plist"
LABEL="com.tutu.screentime.agent"

launchctl bootout "gui/$UID/$LABEL" >/dev/null 2>&1 || true
launchctl bootout "gui/$UID" "$PLIST_PATH" >/dev/null 2>&1 || true

rm -f "$PLIST_PATH"
rm -f "$BIN_PATH"
rm -rf "$RESOURCE_BUNDLE_PATH"

if [ -d "$LOG_DIR" ]; then
  rm -f "$LOG_DIR/stdout.log" "$LOG_DIR/stderr.log"
fi

echo "Uninstalled TuJoPoint Geometry Dash."
`;
}

function buildReleaseReadme({
  convexSiteUrl,
  geometryPackageName,
  extensionPackageName,
}) {
  return [
    "# TuJoPoint Release",
    "",
    `Built against: \`${convexSiteUrl}\``,
    "",
    `## ${geometryPackageName}`,
    "",
    `- Double-click \`${geometryPackageName}/Install TuJoPoint Geometry Dash.command\`.`,
    "- If macOS blocks it, right-click and choose Open once.",
    "",
    `## ${extensionPackageName}`,
    "",
    `- Unzip \`${extensionPackageName}.zip\` if needed.`,
    "- Open `chrome://extensions` in Chrome.",
    "- Turn on Developer mode.",
    "- Click `Load unpacked` and select the extension folder.",
    "",
  ].join("\n");
}

async function loadEnvFile(filePath) {
  if (!existsSync(filePath)) {
    return {};
  }

  const envFile = await readFile(filePath, "utf8");
  const parsed = {};
  for (const rawLine of envFile.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (!key) {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    const inlineCommentIndex = value.indexOf(" #");
    if (inlineCommentIndex !== -1) {
      value = value.slice(0, inlineCommentIndex).trim();
    }

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    parsed[key] = value;
  }

  return parsed;
}

function readPositiveInt(value, fallbackValue) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallbackValue;
  }
  return Math.floor(parsed);
}

function assertHttpUrl(value, name) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`${name} must use http or https.`);
  }
}

async function run(command, args, options = {}) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? rootDir,
      stdio: "inherit",
      shell: false,
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function runAndCapture(command, args, options = {}) {
  return await new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? rootDir,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve(stdout);
        return;
      }
      reject(new Error(stderr.trim() || `${command} ${args.join(" ")} failed.`));
    });
  });
}
