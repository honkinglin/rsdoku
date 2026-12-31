// Checks the pages that the build makes out of index.html.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { LESSONS } from "../src/curriculum.ts";
import { lessonFor } from "../src/lesson-names.ts";
import { buildPages, buildSitemap, renderPage } from "../src/pages.ts";
import { Technique } from "../wasm/rsdoku_wasm.js";

const template = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const all = buildPages(template);
const pages = all.filter(({ file }) => file !== "404.html");
const SITE = "https://rsdoku.vercel.app/";
const addressOf = (file) => new URL(file.replace(/index\.html$/, ""), SITE).href;
const addresses = new Set(pages.map(({ file }) => addressOf(file)));

test("there is a home page, and the lessons, the solver, the print and the privacy page in both languages", () => {
  assert.equal(pages.length, 1 + 2 * (LESSONS.length + 4));
  assert.equal(addresses.size, pages.length);
});

test("links lead to pages and files that exist", () => {
  for (const { file, html } of pages) {
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const url = new URL(link, addressOf(file));
      if (url.origin !== new URL(SITE).origin) continue;
      url.hash = "";
      const path = url.href.slice(SITE.length);
      const isFile = [`../public/${path}`, `../${path}`].some(
        (name) => path !== "" && existsSync(new URL(name, import.meta.url)),
      );
      assert.ok(addresses.has(url.href) || isFile, `${file}: ${link}`);
    }
  }
});

test("each page describes itself, and lists its translation", () => {
  const titles = new Set();
  for (const { file, html } of pages) {
    const [, title] = html.match(/<title>(.+)<\/title>/);
    titles.add(title);
    assert.ok(html.match(/<meta name="description" content="[^"]{20,}"/), file);
    assert.ok(html.includes(`<link rel="canonical" href="${addressOf(file)}" />`), file);
    assert.equal(html.match(/<h1/g).length, 1, file);
    assert.doesNotMatch(html, /undefined|<!-- \/?(play|other|about) -->/, file);
    if (file === "index.html") continue;
    const alternates = [...html.matchAll(/hreflang="[^"]+" href="([^"]+)"/g)].map(([, url]) => url);
    assert.equal(alternates.length, 2, file);
    assert.ok(alternates.includes(addressOf(file)), file);
    assert.ok(alternates.every((url) => addresses.has(url)), file);
    assert.equal(html.includes('id="board"'), file.includes("solver"), file);
    assert.doesNotMatch(html, /win-dialog/, file);
  }
  assert.equal(titles.size, pages.length);
});

test("the site map lists every page", () => {
  const listed = [...buildSitemap().matchAll(/<loc>(.+?)<\/loc>/g)].map(([, url]) => url);
  assert.deepEqual(new Set(listed), addresses);
});

test("the development server finds pages by address", () => {
  assert.match(renderPage(template, "/zh/learn/x-wing/?a=1"), /<html lang="zh-CN"/);
  assert.match(renderPage(template, "/"), /id="board"/);
});

test("every technique in a hint has a lesson", () => {
  const ids = new Set(LESSONS.map(({ id }) => id));
  for (const technique of Object.values(Technique).filter(Number.isInteger)) {
    assert.ok(ids.has(lessonFor(technique)), Technique[technique]);
  }
  assert.equal(lessonFor(Technique.XWing), "x-wing");
  assert.equal(lessonFor(Technique.HiddenTriple), "hidden-pair");
});

test("pages ask for their files at once", () => {
  const files = { play: ["a/play.js", "a/x.wasm"], learn: ["a/learn.js"], solver: [], print: [] };
  const built = new Map(buildPages(template, files).map(({ file, html }) => [file, html]));
  assert.match(built.get("index.html"), /modulepreload" crossorigin href="\.\/a\/play\.js"/);
  assert.match(built.get("index.html"), /as="fetch" type="application\/wasm" crossorigin href="\.\/a\/x\.wasm"/);
  assert.match(built.get("en/learn/x-wing/index.html"), /href="\.\.\/\.\.\/\.\.\/a\/learn\.js"/);
});

test("the page for wrong addresses works from any folder", () => {
  const { html } = all.find(({ file }) => file === "404.html");
  assert.ok(html.indexOf("<base") < html.indexOf("<link"));
  assert.match(html, /noindex/);
  assert.doesNotMatch(html, /href="#|canonical|undefined/);
  assert.doesNotMatch(buildSitemap(), /404/);
});
