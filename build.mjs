import { mkdir, rm, readFile, writeFile, readdir, cp } from "node:fs/promises";
import path from "node:path";
import { minify as minifyHtml } from "html-minifier-terser";
import JavaScriptObfuscator from "javascript-obfuscator";
import CleanCSS from "clean-css";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

// Keep the output difficult to read without rewriting JavaScript control flow.
// The previous aggressive preset could break complex animation/API code and
// made the browser do unnecessary work on every page load.
const JS_OPTIONS = {
  compact: true,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  stringArray: true,
  stringArrayEncoding: ["base64"],
  stringArrayRotate: true,
  stringArrayShuffle: true,
  stringArrayThreshold: 0.55,
  splitStrings: false,
  simplify: true,
  selfDefending: false,
  transformObjectKeys: false,
  renameGlobals: false,
  identifierNamesGenerator: "hexadecimal",
  numbersToExpressions: false,
  unicodeEscapeSequence: false
};

const HTML_OPTIONS = {
  collapseWhitespace: true,
  conservativeCollapse: false,
  removeComments: true,
  removeRedundantAttributes: true,
  removeScriptTypeAttributes: true,
  removeStyleLinkTypeAttributes: true,
  useShortDoctype: true,
  minifyCSS: true,
  minifyJS: false,
  keepClosingSlash: true
};

const cleanCss = new CleanCSS({ level: 2 });

function obfuscateJavaScript(code, label = "JavaScript") {
  if (!code.trim()) return code;
  try {
    return JavaScriptObfuscator.obfuscate(code, JS_OPTIONS).getObfuscatedCode();
  } catch (error) {
    throw new Error("Could not obfuscate " + label + ": " + error.message);
  }
}

function obfuscateInlineScripts(html) {
  return html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (tag, attrs, code) => {
    if (/\bsrc\s*=/i.test(attrs) || /\bdata-no-obfuscate\b/i.test(attrs) || !code.trim()) return tag;

    const type = (attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || "";
    const isJavaScript = !type || /^(text|application)\/(javascript|ecmascript)$|^module$/i.test(type);
    if (!isJavaScript) return tag;

    return tag.replace(code, obfuscateJavaScript(code, "inline script"));
  });
}

async function processFile(source, destination) {
  const extension = path.extname(source).toLowerCase();

  if ([".js", ".mjs", ".cjs"].includes(extension)) {
    const code = await readFile(source, "utf8");
    const withoutSourceMap = code.replace(/\n?\/\/[#@] sourceMappingURL=.*?\s*$/gm, "");
    await writeFile(destination, obfuscateJavaScript(withoutSourceMap, path.relative(ROOT, source)), "utf8");
    return;
  }

  if (extension === ".css") {
    const css = await readFile(source, "utf8");
    const result = cleanCss.minify(css);
    if (result.errors.length) {
      throw new Error("CSS minification failed for " + path.relative(ROOT, source) + ": " + result.errors.join("; "));
    }
    await writeFile(destination, result.styles, "utf8");
    return;
  }

  if ([".html", ".htm"].includes(extension)) {
    const html = await readFile(source, "utf8");
    const minifiedHtml = await minifyHtml(html, HTML_OPTIONS);
    const protectedHtml = obfuscateInlineScripts(minifiedHtml);
    await writeFile(destination, protectedHtml, "utf8");
    return;
  }

  await cp(source, destination);
}

async function copyAndProtect(sourceDir, outputDir) {
  const entries = await readdir(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const name = entry.name;
    if ([".git", ".github", "node_modules", "dist"].includes(name)) continue;
    if (["build.mjs", "package.json", "package-lock.json", "README.md"].includes(name)) continue;

    const source = path.join(sourceDir, name);
    const destination = path.join(outputDir, name);

    if (entry.isDirectory()) {
      await mkdir(destination, { recursive: true });
      await copyAndProtect(source, destination);
    } else {
      await processFile(source, destination);
    }
  }
}

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await copyAndProtect(ROOT, DIST);
await writeFile(path.join(DIST, ".nojekyll"), "", "utf8");

console.log("Protected build complete: HTML minified, inline and local JavaScript safely obfuscated, CSS minified, assets copied.");
