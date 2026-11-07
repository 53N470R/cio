import fs from "node:fs";
import { createHash } from "node:crypto";
const buildId = createHash("sha256")
  .update(fs.readFileSync("dist/index.html"))
  .digest("hex")
  .slice(0, 12);
const template = fs.readFileSync("public/sw.js", "utf8");
fs.writeFileSync("dist/sw.js", template.replace("__BUILD_ID__", buildId));
console.log(`PWA service worker version: ${buildId}`);

// Raster app icons are generated from the same approved orbital mark as the tab icon.
const atlasIcons = JSON.parse(fs.readFileSync("shared/atlas-icons.json", "utf8"));
for (const size of [192, 512]) fs.writeFileSync(`dist/icon-${size}.png`, Buffer.from(atlasIcons[size], "base64"));
