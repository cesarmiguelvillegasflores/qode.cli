// Builds dist/ for the npm package (npm runs it before packing and publishing).
import { execFileSync } from "node:child_process";
import { cpSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const tsc = join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc");

rmSync(join(root, "dist"), { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", "tsconfig.build.json"], { cwd: root, stdio: "inherit" });
// What is read from disk beside the code: palettes, the bundled skill, the Windows helper.
cpSync(join(root, "src"), join(root, "dist"), {
    recursive: true,
    filter: (path) => statSync(path).isDirectory() || !/\.(ts|js)$/.test(path),
});
