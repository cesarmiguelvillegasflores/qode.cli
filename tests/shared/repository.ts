import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type { Ejecutar } from "../../src/shared/git.ts";

// Como `pi.exec`: sin entrada estándar.
export const ejecutar: Ejecutar = (comando, args, { cwd }) =>
    new Promise((resolver) => {
        const proceso = spawn(comando, args, { cwd, stdio: ["ignore", "pipe", "ignore"] });
        let stdout = "";
        proceso.stdout.on("data", (datos) => (stdout += datos));
        proceso.on("close", (code) => resolver({ code: code ?? 1, stdout }));
    });

// Un repositorio vacío en una carpeta temporal, sin la configuración del usuario.
export function crearRepositorio(t: TestContext) {
    const carpeta = realpathSync(mkdtempSync(join(tmpdir(), "qode-git-")));
    t.after(() => rmSync(carpeta, { recursive: true, force: true }));
    const git = (...args: string[]) =>
        execFileSync("git", ["-c", "user.name=p", "-c", "user.email=p@p", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args], {
            cwd: carpeta,
            stdio: ["ignore", "pipe", "ignore"],
        });
    git("init", "-q");
    return { carpeta, git };
}
