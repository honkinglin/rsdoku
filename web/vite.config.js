import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

/** Writes the service worker, with a list of all files the game needs. */
function serviceWorker() {
  let outDir;
  return {
    name: "service-worker",
    apply: "build",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const source = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(outDir.length + 1))
        .map((file) => file.replaceAll("\\", "/"))
        // Browsers with service workers use the woff2 fonts instead.
        .filter((file) => file !== "sw.js" && !file.endsWith(".woff"))
        .sort();
      const hash = createHash("sha256").update(source);
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const list = files.map((file) => (file === "index.html" ? "./" : file));
      writeFileSync(
        join(outDir, "sw.js"),
        `const VERSION = "${hash.digest("hex").slice(0, 12)}";\n` +
          `const FILES = ${JSON.stringify(list)};\n${source}`,
      );
    },
  };
}

// Relative URLs, so the site works under any GitHub Pages path.
export default defineConfig({ base: "./", plugins: [serviceWorker()] });
