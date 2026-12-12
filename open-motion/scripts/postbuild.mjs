import { copyFileSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const srcSharedPkg = join(root, "src", "shared", "package.json");
const distSrcShared = join(root, "dist", "src", "shared");
const distSharedPkg = join(distSrcShared, "package.json");
const distNodeModulesShared = join(root, "dist", "node_modules", "@openmotion", "shared");

if (!existsSync(distSrcShared)) {
  console.error("[postbuild] dist/src/shared not found — run tsc first");
  process.exit(1);
}

copyFileSync(srcSharedPkg, distSharedPkg);
console.log("[postbuild] copied shared package.json → dist/src/shared/package.json");

mkdirSync(dirname(distNodeModulesShared), { recursive: true });
if (existsSync(distNodeModulesShared)) {
  rmSync(distNodeModulesShared, { recursive: true, force: true });
}
symlinkSync("../../src/shared", distNodeModulesShared, "dir");
console.log("[postbuild] linked dist/node_modules/@openmotion/shared → ../../src/shared");
