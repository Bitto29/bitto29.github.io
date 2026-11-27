import { mkdir, rm, readFile, writeFile, readdir, cp } from "node:fs/promises";
import path from "node:path";
import { minify as minifyHtml } from "html-minifier-terser";
import JavaScriptObfuscator from "javascript-obfuscator";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

const JS_OPTIONS = {
  compact: true,
  controlFlowFlattening: true,
  controlFlowFlatteningThreshold: 0.25,
  deadCodeInjection: true,
  deadCodeInjectionThreshold: 0.05,
  stringArray: true,
  stringArrayEncoding: ["base64"],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayThreshold: 0.7,
  splitStrings: true,
  splitStringsChunkLength: 8,
  simplify: true,
  selfDefending: true,
  transformObjectKeys: true,
  renameGlobals: false
};

const HTML_OPTIONS = {
  collapseWhitespace: true,
  removeComments: true,
  removeRedundantAttributes: true,
  removeScriptTypeAttributes: true,
  removeStyleLinkTypeAttributes: true,
  useShortDoctype: true,
  minifyCSS: true,
  minifyJS: false
};

function obfuscateInlineScripts(html) {
  return html.replace(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi, (tag, attrs, code) => {
    if (/\\bsrc\\s*=/i.test(attrs) || !code.trim()) return tag;

    const type = (attrs.match(/\\btype\\s*=\\s*["']?([^"'\\s>]+)/i) || [])[1] || "";
    const isJavaScript = !type || /^(text|application)\\/(javascript|ecmascript)$|^module$/i.test(type);
    if (!isJavaScript) return tag;

    const obfuscated = JavaScriptObfuscator.obfuscate(code, JS_OPTIONS).getObfuscatedCode();
    return tag.replace(code, obfuscated);
  });
}

async function copyPublicAssets(sourceDir, outputDir) {
  const entries = await readdir(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const name = entry.name;
    if ([".git", ".github", "node_modules", "dist"].includes(name)) continue;
    if (["index.html", "build.mjs", "package.json", "package-lock.json", "README.md"].includes(name)) continue;

    const source = path.join(sourceDir, name);
    const destination = path.join(outputDir, name);
    if (entry.isDirectory()) {
      await cp(source, destination, { recursive: true });
    } else {
      await cp(source, destination);
    }
  }
}

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });

const sourceHtml = await readFile(path.join(ROOT, "index.html"), "utf8");
const protectedHtml = obfuscateInlineScripts(sourceHtml);
const outputHtml = await minifyHtml(protectedHtml, HTML_OPTIONS);

await writeFile(path.join(DIST, "index.html"), outputHtml, "utf8");
await copyPublicAssets(ROOT, DIST);
await writeFile(path.join(DIST, ".nojekyll"), "", "utf8");

console.log("Portfolio built: inline JavaScript obfuscated, HTML/CSS minified, assets copied to dist/.");
