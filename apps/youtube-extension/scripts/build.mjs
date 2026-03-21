import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const root = new URL("..", import.meta.url);
const dist = path.join(root.pathname, "dist");
const source = path.join(root.pathname, "extension");

await rm(dist, { force: true, recursive: true });
await mkdir(dist, { recursive: true });
await cp(source, dist, { recursive: true });

console.log("Prepared extension files in apps/youtube-extension/dist");
