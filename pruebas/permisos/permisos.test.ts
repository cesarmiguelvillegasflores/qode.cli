import assert from "node:assert/strict";
import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MODOS, ponerModo } from "../../src/comun/modo.ts";
import type { Modo } from "../../src/comun/modo.ts";
import { permisos } from "../../src/extensiones/permisos/index.ts";
import { crearCarpetas } from "./carpetas.ts";

const UNA_VEZ = "Allow once";
const SESION = "Allow for this session";
const BLOQUEAR = "Block";

afterEach(() => ponerModo("manual"));

// Carga la extensión con un Pi mínimo que responde siempre lo indicado.
function abrir(cwd: string, hasUI = true) {
    const dialogos: { titulo: string; opciones: string[] }[] = [];
    const usuario: { respuesta: string | undefined } = { respuesta: undefined };
    const manejadores = new Map<string, Function>();
    // Lo que avisa a la ayuda, en orden.
    const avisos: string[] = [];

    permisos({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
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
            const resultado = await manejadores.get("tool_call")!({ toolName, input }, ctx);
            return resultado?.block !== true;
        },
        // Lo que el modelo lee de una herramienta que devolvió este texto.
        leer(toolName: string, input: object, text: string): string {
            const content = [{ type: "text", text }];
            const resultado = manejadores.get("tool_result")!({ toolName, input, content }, ctx);
            return (resultado?.content ?? content).map((parte: { text: string }) => parte.text).join("\n");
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

// Lo que pasa con cada acción: S (sí), N (no), P (pregunta, y ofrece permitirlo
// en la sesión) o U (pregunta siempre).
const TABLA: [accion: string, herramienta: string, input: object, porModo: Record<Modo, string>][] = [
    ["leer", "read", { path: "src/a.ts" }, { plan: "S", manual: "S", auto: "S" }],
    ["buscar", "grep", { pattern: "x" }, { plan: "S", manual: "S", auto: "S" }],
    ["listar", "ls", {}, { plan: "S", manual: "S", auto: "S" }],
    ["editar dentro", "edit", { path: "src/a.ts" }, { plan: "N", manual: "P", auto: "S" }],
    ["crear dentro", "write", { path: "nuevo.ts" }, { plan: "N", manual: "P", auto: "S" }],
    ["editar fuera", "write", { path: "../c.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar un enlace a fuera", "edit", { path: "enlace.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar un hook", "write", { path: ".git/hooks/pre-commit" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar una extensión", "write", { path: "src/../.pi/extensions/a.ts" }, { plan: "N", manual: "U", auto: "U" }],
    ["editar claves", "write", { path: ".env" }, { plan: "N", manual: "U", auto: "U" }],
    ["comando de lectura", "bash", { command: "git status" }, { plan: "S", manual: "P", auto: "P" }],
    ["otro comando", "bash", { command: "npm test" }, { plan: "N", manual: "P", auto: "P" }],
    ["powershell", "powershell", { command: "ls" }, { plan: "N", manual: "P", auto: "P" }],
    ["comando peligroso", "bash", { command: "rm -rf src" }, { plan: "N", manual: "U", auto: "U" }],
    ["leer claves", "read", { path: ".env" }, { plan: "U", manual: "U", auto: "U" }],
    ["buscar en claves", "grep", { pattern: "x", path: "config/.env" }, { plan: "U", manual: "U", auto: "U" }],
    ["buscar por claves", "grep", { pattern: "x", glob: "**/.env*" }, { plan: "U", manual: "U", auto: "U" }],
    ["ver claves", "bash", { command: "cat .env" }, { plan: "U", manual: "U", auto: "U" }],
    ["mover claves", "bash", { command: "cp .env b" }, { plan: "N", manual: "U", auto: "U" }],
    ["herramienta MCP", "mcp__web__search", { q: "x" }, { plan: "U", manual: "P", auto: "P" }],
    ["marcar los todos", "update_todos", {}, { plan: "S", manual: "S", auto: "S" }],
    ["presentar el plan", "present_plan", { plan: "x" }, { plan: "S", manual: "S", auto: "S" }],
];

test("cada modo permite, pregunta o bloquea lo suyo", async (t) => {
    const { proyecto } = crearCarpetas(t);
    for (const modo of MODOS) {
        ponerModo(modo);
        for (const [accion, herramienta, input, porModo] of TABLA) {
            const { dialogos, llamar } = abrir(proyecto);
            const paso = await llamar(herramienta, input);
            const opciones = dialogos[0]?.opciones;
            const resultado = !opciones ? (paso ? "S" : "N") : opciones.includes(SESION) ? "P" : "U";
            assert.equal(resultado, porModo[modo], `${modo}: ${accion}`);
        }
    }
});

test("en plan no vale el permiso de sesión, y al volver sí", async (t) => {
    const { proyecto } = crearCarpetas(t);
    const { dialogos, llamar } = abrir(proyecto);
    await llamar("write", { path: "c.ts" }, SESION);
    await llamar("bash", { command: "npm test" }, SESION);
    await llamar("mcp__a", {}, SESION);
    ponerModo("plan");
    assert.equal(await llamar("write", { path: "c.ts" }), false);
    assert.equal(await llamar("bash", { command: "npm test" }), false);
    assert.equal(dialogos.length, 3);
    assert.equal(await llamar("mcp__a", {}), false);
    assert.equal(dialogos.length, 4);
    ponerModo("manual");
    assert.equal(await llamar("bash", { command: "npm test" }), true);
    // Tampoco sirve para leer claves con bash.
    assert.equal(await llamar("bash", { command: "cat .env" }), false);
});

test("sin interfaz no valen los modos, ni leer claves", async (t) => {
    const { proyecto } = crearCarpetas(t);
    for (const modo of MODOS) {
        ponerModo(modo);
        const { dialogos, llamar } = abrir(proyecto, false);
        assert.equal(await llamar("write", { path: "c.ts" }), false);
        assert.equal(await llamar("bash", { command: "git status" }), false);
        assert.equal(await llamar("read", { path: ".env" }), false);
        assert.equal(await llamar("read", { path: "src/a.ts" }), true);
        assert.equal(dialogos.length, 0);
    }
});

test("reconoce las claves detrás de un enlace", async (t) => {
    const { proyecto, externa } = crearCarpetas(t);
    writeFileSync(join(externa, ".env"), "CLAVE=1");
    symlinkSync(join(externa, ".env"), join(proyecto, "notas.txt"));
    const { dialogos, llamar } = abrir(proyecto);
    assert.equal(await llamar("read", { path: "notas.txt" }), false);
    assert.ok(dialogos[0]!.titulo.includes(join(externa, ".env")));
});

test("buscar en una carpeta no enseña las claves que haya en ella", (t) => {
    const { proyecto } = crearCarpetas(t);
    const { leer } = abrir(proyecto);
    const salida = "src/a.ts:1: CLAVE\n.env:3: CLAVE=secreto\n.env-4- OTRA=secreto\nb.ts:2: usa .env:1: x";
    const leido = leer("grep", { pattern: "CLAVE" }, salida);
    assert.doesNotMatch(leido, /secreto/);
    assert.match(leido, /src\/a\.ts:1: CLAVE\nb\.ts:2: usa/);
    assert.match(leido, /hidden in files.*: \.env\./);
    // Si el usuario permitió buscar ahí, se ve; y sin claves no cambia nada.
    assert.match(leer("grep", { pattern: "CLAVE", path: ".env" }, ".env:3: CLAVE=secreto"), /secreto/);
    assert.equal(leer("grep", { pattern: "x" }, "src/a.ts:1: x"), "src/a.ts:1: x");
    assert.equal(leer("read", { path: "a" }, ".env:3: x"), ".env:3: x");
});
