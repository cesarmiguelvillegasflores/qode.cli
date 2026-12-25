import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import type { Archivo } from "../../src/comun/cambios.ts";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import { cambios } from "../../src/extensiones/cambios/index.ts";
import { textos } from "../../src/extensiones/cambios/textos.ts";
import { Vista } from "../../src/extensiones/cambios/vista.ts";

afterEach(() => ponerIdioma("en"));

const ENTER = "\r";
const ESC = "\x1b";
const ABAJO = "\x1b[B";
const DERECHA = "\x1b[C";
const CTRL_R = "\x12";

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => texto,
    bold: (texto: string) => texto,
} as any;

function preparar(archivos: Archivo[], diffs: Record<string, string[] | undefined> = {}, filas = 30, inicial?: Archivo) {
    let cerrada = false;
    const editados: [string, number | undefined][] = [];
    const vista = new Vista({
        archivos,
        inicial,
        editar: ({ ruta }, linea) => editados.push([ruta, linea]),
        leerDiff: async ({ ruta }) => diffs[ruta],
        theme,
        filasTerminal: () => filas,
        borde: (texto) => texto,
        redibujar: () => {},
        cerrar: () => (cerrada = true),
    });
    const ver = (ancho = 80) => {
        const lineas = vista.render(ancho);
        for (const linea of lineas) {
            assert.equal(visibleWidth(linea), ancho, JSON.stringify(linea));
        }
        return lineas.map(stripTerminalSequences).join("\n");
    };
    return {
        ver,
        cerrada: () => cerrada,
        editados,
        clic: (x: number) => {
            const { length } = vista.render(80);
            vista.handleMouse({ type: "click", button: "left", x, y: length - 2, height: length } as TuiMouseEvent);
        },
        pulsar: async (...teclas: string[]) => {
            for (const tecla of teclas) {
                vista.handleInput(tecla);
                await new Promise((seguir) => setImmediate(seguir));
            }
        },
    };
}

const A: Archivo = { ruta: "src/a.ts", tipo: "modificado", mas: 2, menos: 1 };
const B: Archivo = { ruta: "b.ts", tipo: "nuevo", mas: 9, menos: 0, sinSeguir: true };

test("lista los archivos por grupos y Enter abre su diff", async () => {
    const v = preparar([B, A], { "src/a.ts": ["@@ -1 +1,2 @@", "-uno", "+dos", "+tres"], "b.ts": [] });
    const lista = v.ver();
    assert.match(lista, /Modified[^]*src\/a\.ts +\+2 -1[^]*New[^]*b\.ts +\+9 -0/);
    await v.pulsar(ENTER);
    assert.match(v.ver(), /src\/a\.ts +\+2 -1[^]*1 - uno[^]*1 \+ dos[^]*2 \+ tres[^]*1\/2/);
    await v.pulsar(DERECHA);
    assert.match(v.ver(), /b\.ts[^]*No line changed[^]*2\/2/);
    // No hay más archivos.
    await v.pulsar(DERECHA);
    assert.match(v.ver(), /2\/2/);
    await v.pulsar(ESC);
    assert.equal(v.ver(), lista);
    assert.equal(v.cerrada(), false);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
});

test("se desplaza sin pasarse y Ctrl+R cierra desde el diff", async () => {
    const lineas = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = preparar([A], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lineas] });
    await v.pulsar(ENTER);
    v.ver();
    await v.pulsar(ABAJO);
    assert.doesNotMatch(v.ver(), /fila-0\./);
    assert.match(v.ver(), /fila-1\./);
    await v.pulsar("\x1b[F");
    assert.match(v.ver(), /fila-59\./);
    await v.pulsar("\x1b[H", ESC, ENTER);
    assert.match(v.ver(), /fila-0\./);
    await v.pulsar(CTRL_R);
    assert.equal(v.cerrada(), true);
});

test("ninguna línea se sale del panel, tampoco en terminales mínimas", async () => {
    const larga = "x日".repeat(100);
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const [ancho, filas] of [[100, 40], [30, 10], [13, 5]] as const) {
            const archivo = { ...A, ruta: `carpeta/${larga}.ts` };
            const v = preparar([archivo], { [archivo.ruta]: ["@@ -1 +1 @@ " + larga, `+${larga}`] }, filas);
            v.ver(ancho);
            await v.pulsar(ENTER);
            v.ver(ancho);
        }
    }
});

test("dice por qué no se ve el contenido", async () => {
    const v = preparar([{ ...A, opaco: true, mas: 0, menos: 0 }]);
    assert.doesNotMatch(v.ver(), /\+0/);
    await v.pulsar(ENTER);
    assert.match(v.ver(), /binary/);
});

test("sin cambios o sin git avisa en vez de abrir", async () => {
    const comandos = new Map<string, any>();
    const avisos: string[] = [];
    let codigo = 1;
    cambios({
        on() {},
        events: { on() {} },
        registerCommand: (nombre: string, opciones: unknown) => comandos.set(nombre, opciones),
        exec: async (_c: string, args: string[]) => ({
            code: codigo,
            stdout: args.includes("rev-parse") ? "/repo\n" : "",
        }),
    } as unknown as ExtensionAPI);
    const ctx = { cwd: "/repo", mode: "print", ui: { notify: (texto: string) => avisos.push(texto) } };
    const { handler } = comandos.get("qode:changes");
    await handler("", ctx);
    codigo = 0;
    await handler("", ctx);
    assert.deepEqual(avisos, [textos().sinGit, textos().sinCambios]);
});

test("se puede abrir ya en un archivo, y «e» lo edita por su primer cambio", async () => {
    const borrado: Archivo = { ruta: "z.ts", tipo: "borrado", mas: 0, menos: 1 };
    const diffs = { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": ["@@ -1 +0,0 @@", "-x"] };
    const v = preparar([B, A, borrado], diffs, 30, A);
    // La primera tecla da tiempo a leer el diff.
    await v.pulsar("\x1b[A", "e");
    assert.deepEqual(v.editados, [["src/a.ts", 5]]);
    // Un archivo borrado no se puede editar.
    await v.pulsar(DERECHA, DERECHA, "e");
    assert.match(v.ver(), /z\.ts/);
    assert.equal(v.editados.length, 1);
    await v.pulsar("\x1b");
    assert.equal(v.cerrada(), true);
});

test("también se edita desde la lista con Tab y pulsando el botón del diff", async () => {
    const borrado: Archivo = { ruta: "z.ts", tipo: "borrado", mas: 0, menos: 1 };
    const v = preparar([A, borrado], { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": [] });
    await v.pulsar("\t");
    assert.deepEqual(v.editados, [["src/a.ts", undefined]]);
    await v.pulsar(ENTER);
    const pie = v.ver().split("\n").at(-2)!;
    v.clic(pie.indexOf("e edit"));
    v.clic(pie.indexOf("scroll"));
    assert.deepEqual(v.editados.slice(1), [["src/a.ts", 5]]);
    await v.pulsar(DERECHA);
    assert.doesNotMatch(v.ver(), /e edit/);
});
