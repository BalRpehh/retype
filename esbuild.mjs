import * as esbuild from "esbuild";

const watch = process.argv.includes("--watch");

/** @type {import("esbuild").BuildOptions} */
const shared = {
  bundle: true,
  sourcemap: true,
  logLevel: "warning",
  minify: !watch,
  target: "es2020",
};

const extensionOptions = {
  ...shared,
  entryPoints: ["src/extension/extension.ts"],
  outfile: "dist/extension.js",
  format: "cjs",
  platform: "node",
  target: "node20",
  external: ["vscode"],
};

const webviewOptions = [
  {
    ...shared,
    entryPoints: ["src/webview/main.ts"],
    outfile: "dist/webview/main.js",
    format: "iife",
    platform: "browser",
  },
  {
    ...shared,
    entryPoints: ["src/webview/stats.ts"],
    outfile: "dist/webview/stats.js",
    format: "iife",
    platform: "browser",
  },
];

if (watch) {
  const contexts = await Promise.all([
    esbuild.context(extensionOptions),
    ...webviewOptions.map((options) => esbuild.context(options)),
  ]);
  await Promise.all(contexts.map((context) => context.watch()));
  console.log("[Retype] Watching extension and webview sources...");
} else {
  await Promise.all([
    esbuild.build(extensionOptions),
    ...webviewOptions.map((options) => esbuild.build(options)),
  ]);
  console.log("[Retype] Build complete.");
}
