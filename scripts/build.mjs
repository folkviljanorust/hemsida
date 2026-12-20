/**
 * Bygger dist/ från folkviljan-github-pages/ (källan till hemsidan).
 */
import { cpSync, rmSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const src = join(root, "folkviljan-github-pages");
const dist = join(root, "dist");

if (!existsSync(src)) {
  console.error("Saknar mappen folkviljan-github-pages/");
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(src, dist, { recursive: true });
writeFileSync(join(dist, "CNAME"), "www.folkviljanorust.se\n");
writeFileSync(join(dist, ".nojekyll"), "");
console.log("Byggt dist/ från folkviljan-github-pages/");
