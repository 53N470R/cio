import fs from "node:fs";
import { createHash } from "node:crypto";
const buildId = createHash("sha256")
  .update(fs.readFileSync("dist/index.html"))
  .digest("hex")
  .slice(0, 12);
const template = fs.readFileSync("public/sw.js", "utf8");
fs.writeFileSync("dist/sw.js", template.replace("__BUILD_ID__", buildId));
console.log(`PWA service worker version: ${buildId}`);
