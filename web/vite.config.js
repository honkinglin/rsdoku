import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineConfig } from "vite";
import { buildPages, buildRobots, buildSitemap, renderPage } from "./src/pages.ts";

/** Files that the site does not need itself. */
const ONLINE_ONLY = ["404.html", "sw.js", "preview.png", "robots.txt", "sitemap.xml"];

/** Makes all pages out of index.html, see src/pages.ts. */
function pages() {
  let outDir;
  let preloads;
  return {
    name: "pages",
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    transformIndexHtml: {
      order: "pre",
      handler: (html, { server, originalUrl }) =>
        server ? renderPage(html, originalUrl ?? "/") : html,
    },
    generateBundle(_, bundle) {
      const files = Object.values(bundle);
      const wasm = files.find(({ fileName }) => fileName.endsWith(".wasm")).fileName;
      const chunkOf = (name) => files.find((file) => file.facadeModuleId?.endsWith(`/src/${name}.ts`));
      const first = files.find(({ isEntry }) => isEntry);
      const withImports = (fileName, found = new Set()) => {
        if (found.has(fileName) || fileName === first.fileName) return found;
        found.add(fileName);
        for (const other of bundle[fileName].imports) withImports(other, found);
        return found;
      };
      preloads = Object.fromEntries(
        ["play", "learn", "solver", "print"].map((name) => [
          name,
          [...withImports(chunkOf(name).fileName), wasm],
        ]),
      );
    },
    closeBundle() {
      const write = (file, text) => {
        mkdirSync(dirname(join(outDir, file)), { recursive: true });
        writeFileSync(join(outDir, file), text);
      };
      const template = readFileSync(join(outDir, "index.html"), "utf8");
      for (const { file, html } of buildPages(template, preloads)) write(file, html);
      write("sitemap.xml", buildSitemap());
      write("robots.txt", buildRobots());
    },
  };
}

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
        .filter((file) => !file.endsWith(".woff") && !ONLINE_ONLY.includes(file))
        .sort();
      const hash = createHash("sha256").update(source);
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      const list = files.map((file) => file.replace(/^index\.html$/, "./").replace(/\/index\.html$/, "/"));
      writeFileSync(
        join(outDir, "sw.js"),
        `const VERSION = "${hash.digest("hex").slice(0, 12)}";\n` +
          `const FILES = ${JSON.stringify(list)};\n${source}`,
      );
    },
  };
}

// Relative URLs, so the site works under any GitHub Pages path.
export default defineConfig({ base: "./", plugins: [pages(), serviceWorker()] });
