import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_REPOSITORIO } from "../../src/comun/git.ts";
import { cambios } from "../../src/extensiones/cambios/index.ts";
import { sePuedeCrear } from "../../src/extensiones/cambios/repositorio.ts";
import { textos } from "../../src/extensiones/cambios/textos.ts";

function carpeta(t: TestContext) {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

// Pide los cambios en una carpeta y responde a la oferta.
async function pedir(cwd: string, respuesta: string | undefined, { mode = "tui", falla = false } = {}) {
    let handler: any;
    const avisos: string[] = [];
    const preguntas: string[] = [];
    const emitidos: unknown[] = [];
    cambios({
        on() {},
        events: { on() {}, emit: (evento: string, dato: unknown) => emitidos.push([evento, dato]) },
        registerCommand: (_n: string, opciones: any) => (handler = opciones.handler),
        exec: (comando: string, args: string[], { cwd }: { cwd: string }) =>
            new Promise((resolver) => {
                if (falla && args[0] === "init") {
                    resolver({ code: 1, stdout: "" });
                    return;
                }
                // Sin entrada, como el de pi: `hash-object --stdin` la espera.
                execFile(comando, args, { cwd }, (error, stdout) =>
                    resolver({ code: error ? 1 : 0, stdout }),
                ).stdin?.end();
            }),
    } as unknown as ExtensionAPI);
    await handler("", {
        cwd,
        mode,
        ui: {
            notify: (texto: string) => avisos.push(texto),
            select: async (titulo: string) => (preguntas.push(titulo), respuesta),
        },
    });
    return { avisos, preguntas, emitidos };
}

test("crea el repositorio solo si se elige", async (t) => {
    const dir = carpeta(t);
    for (const respuesta of [undefined, textos().noCrearRepo]) {
        const { preguntas } = await pedir(dir, respuesta);
        assert.equal(preguntas.length, 1);
        assert.equal(existsSync(join(dir, ".git")), false);
    }
    const { avisos, emitidos } = await pedir(dir, textos().crearRepo);
    assert.deepEqual(emitidos, [[EVENTO_REPOSITORIO, dir]]);
    assert.equal(existsSync(join(dir, ".git")), true);
    assert.deepEqual(avisos, [textos().repoCreado, textos().sinCambios]);
    // Ya no se ofrece.
    assert.deepEqual((await pedir(dir, undefined)).preguntas, []);
});

test("si git falla lo dice, y fuera de la interfaz no pregunta", async (t) => {
    const dir = carpeta(t);
    const { avisos } = await pedir(dir, textos().crearRepo, { falla: true });
    assert.deepEqual(avisos, [textos().fallo(textos().repoFallido)]);
    const impresa = await pedir(dir, textos().crearRepo, { mode: "print" });
    assert.deepEqual([impresa.preguntas, impresa.avisos], [[], [textos().sinGit]]);
});

test("no lo ofrece en la carpeta personal o por encima, ni donde ya hay uno", (t) => {
    const dir = carpeta(t);
    const personal = join(dir, "home", "ana");
    const proyecto = join(personal, "web", "src");
    mkdirSync(proyecto, { recursive: true });
    assert.equal(sePuedeCrear(proyecto, personal), true);
    for (const no of [personal, join(dir, "home"), parse(dir).root]) {
        assert.equal(sePuedeCrear(no, personal), false);
    }
    // Uno que git no pudo leer, también en una carpeta de más arriba.
    writeFileSync(join(personal, "web", ".git"), "gitdir: /no/existe");
    assert.equal(sePuedeCrear(proyecto, personal), false);
});
