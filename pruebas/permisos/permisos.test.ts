import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { permisos } from "../../src/extensiones/permisos/index.ts";
import { crearCarpetas } from "./carpetas.ts";

const UNA_VEZ = "Allow once";
const SESION = "Allow for this session";
const BLOQUEAR = "Block";

// Carga la extensión con un Pi mínimo que responde siempre lo indicado.
function abrir(cwd: string, hasUI = true) {
    const dialogos: { titulo: string; opciones: string[] }[] = [];
    const usuario: { respuesta: string | undefined } = { respuesta: undefined };
    let manejador: Function | undefined;
    // Lo que avisa a la ayuda, en orden.
    const avisos: string[] = [];

    permisos({
        on: (_evento: string, funcion: Function) => {
            manejador = funcion;
        },
        events: {
            emit: (_evento: string, { estado, herramienta }: { estado: string; herramienta: string }) =>
                avisos.push(`${estado} ${herramienta}`),
        },
    } as unknown as ExtensionAPI);

    const ctx = {
        cwd,
        hasUI,
        ui: {
            select: async (titulo: string, opciones: string[]) => {
                dialogos.push({ titulo, opciones });
                return usuario.respuesta;
            },
        },
    };

    return {
        dialogos,
        avisos,
        async llamar(toolName: string, input: object, respuesta?: string) {
            usuario.respuesta = respuesta;
            const resultado = await manejador?.({ toolName, input }, ctx);
            return resultado?.block !== true;
        },
    };
}

test("el permiso de sesión cubre write y edit solo dentro del proyecto", async (t) => {
    const { proyecto, externa } = crearCarpetas(t);
    const { dialogos, llamar } = abrir(proyecto);

    assert.equal(await llamar("write", { path: "c.ts" }, SESION), true);
    assert.equal(await llamar("edit", { path: "src/a.ts" }), true);
    assert.equal(dialogos.length, 1);

    for (const herramienta of ["write", "edit"]) {
        assert.equal(await llamar(herramienta, { path: "enlace.ts" }), false);
        const dialogo = dialogos.at(-1);
        assert.deepEqual(dialogo?.opciones, [UNA_VEZ, BLOQUEAR]);
        assert.ok(dialogo?.titulo.includes(join(externa, "b.ts")));
    }

    assert.equal(await llamar("write", { path: "../c.ts" }, UNA_VEZ), true);
    assert.equal(await llamar("write", { path: "../c.ts" }), false);
    assert.equal(await llamar("write", { path: "roto.ts" }), false);
    assert.equal(await llamar("edit", { path: "no-existe.ts" }), false);
    assert.equal(dialogos.length, 7);
});

test("el permiso de sesión de bash no cubre los comandos peligrosos", async (t) => {
    const { proyecto } = crearCarpetas(t);
    const { dialogos, llamar } = abrir(proyecto);

    assert.equal(await llamar("bash", { command: "ls" }, SESION), true);
    assert.equal(await llamar("bash", { command: "pwd" }), true);
    assert.equal(dialogos.length, 1);
    assert.equal(await llamar("bash", { command: "git clean -fd" }), false);
    assert.deepEqual(dialogos.at(-1)?.opciones, [UNA_VEZ, BLOQUEAR]);
    // Aceptar comandos no autoriza archivos.
    assert.equal(await llamar("write", { path: "c.ts" }, BLOQUEAR), false);
});

test("sin interfaz bloquea todo menos la lectura", async (t) => {
    const { proyecto } = crearCarpetas(t);
    const { dialogos, llamar } = abrir(proyecto, false);

    assert.equal(await llamar("read", { path: "../c.ts" }), true);
    assert.equal(await llamar("write", { path: "c.ts" }), false);
    assert.equal(await llamar("bash", { command: "ls" }), false);
    assert.equal(dialogos.length, 0);
});

test("escapa los caracteres de control de lo que muestra", async (t) => {
    const { proyecto } = crearCarpetas(t);
    const { dialogos, llamar } = abrir(proyecto);

    await llamar("write", { path: "../\u001b[2Kc.ts" });
    await llamar("bash", { command: "ls \u202e" });
    await llamar("otra", { texto: "\u202e" });
    for (const { titulo } of dialogos) {
        assert.doesNotMatch(titulo, /[\u001b\u202e]/);
    }
    assert.equal(dialogos.length, 3);
});

test("avisa por pi.events al preguntar y al responder", async (t) => {
    const { proyecto } = crearCarpetas(t);
    const { avisos, llamar } = abrir(proyecto);
    await llamar("read", { path: "a.ts" });
    await llamar("bash", { command: "ls" }, BLOQUEAR);
    assert.deepEqual(avisos, ["pregunta bash", "respondida bash"]);
});
