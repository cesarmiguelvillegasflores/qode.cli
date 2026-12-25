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
    const leidos: string[] = [];
    const editados: [string, number | undefined][] = [];
    const vista = new Vista({
        archivos,
        inicial,
        editar: ({ ruta }, linea) => editados.push([ruta, linea]),
        leerDiff: async ({ ruta }) => {
            leidos.push(ruta);
            return diffs[ruta];
        },
        theme,
        filasTerminal: () => filas,
        borde: (texto) => texto,
        redibujar: () => {},
        cerrar: () => (cerrada = true),
    });
    const ver = (ancho = 100) => {
        const lineas = vista.render(ancho);
        // A pantalla completa.
        assert.equal(lineas.length, Math.max(4, filas));
        for (const linea of lineas) {
            assert.equal(visibleWidth(linea), ancho, JSON.stringify(linea));
        }
        return lineas.map(stripTerminalSequences).join("\n");
    };
    return {
        ver,
        cerrada: () => cerrada,
        editados,
        leidos,
        raton: async (type: "click" | "wheel", x: number, y: number, ancho = 100, wheelDelta?: number) => {
            const height = vista.render(ancho).length;
            vista.handleMouse({ type, button: "left", x, y, height, wheelDelta } as TuiMouseEvent);
            await new Promise((seguir) => setImmediate(seguir));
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

const DIFFS = { "src/a.ts": ["@@ -1 +1,2 @@", "-uno", "+dos", "+tres"], "b.ts": [] };

test("la lista por grupos y, al lado, el diff del elegido", async () => {
    const v = preparar([B, A], DIFFS);
    assert.match(v.ver(), /■ CHANGES ─+ 2 files · \+11 -1 ─╮/);
    assert.match(v.ver(), /│ Reading…/);
    // Cualquier tecla da tiempo a leerlo.
    await v.pulsar("\x1b[A");
    const lista = v.ver();
    assert.match(lista, /Modified[^]*▌ src\/a\.ts +\+2 -1 │[^]*New[^]*b\.ts +\+9 -0/);
    assert.match(lista, /│ src\/a\.ts +\+2 -1 │\n[^]*│ 1 - uno[^]*│ 1 \+ dos[^]*│ 2 \+ tres[^]*1\/2/);
    await v.pulsar(ABAJO);
    assert.match(v.ver(), /│ b\.ts [^]*No line changed[^]*▌ b\.ts[^]*2\/2/);
    // No hay más archivos.
    await v.pulsar(ABAJO);
    assert.match(v.ver(), /2\/2/);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
});

test("Enter pasa el teclado al diff, con sus teclas, y Esc lo devuelve", async () => {
    const v = preparar([B, A], DIFFS);
    await v.pulsar(ENTER, DERECHA);
    assert.match(v.ver(), /▌ b\.ts[^]*2\/2/);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), false);
    // Las letras vuelven a ser de la búsqueda.
    await v.pulsar("e");
    assert.deepEqual(v.editados, []);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
});

test("buscar cambia la lista y el diff", async () => {
    const v = preparar([B, A], DIFFS);
    await v.pulsar("b", ".");
    assert.doesNotMatch(v.ver(), /a\.ts/);
    assert.match(v.ver(), /▌ b\.ts[^]*1\/1/);
    await v.pulsar("z", ENTER, "\t");
    assert.match(v.ver(), /No matching files/);
    assert.deepEqual(v.editados, []);
});

test("se desplaza sin pasarse, también desde la lista, y Ctrl+R cierra desde el diff", async () => {
    const lineas = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = preparar([A], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lineas] });
    await v.pulsar(ENTER);
    v.ver();
    await v.pulsar(ABAJO);
    assert.doesNotMatch(v.ver(), /fila-0\./);
    assert.match(v.ver(), /fila-1\./);
    await v.pulsar("\x1b[F");
    assert.match(v.ver(), /fila-59\./);
    await v.pulsar("\x1b[H");
    assert.match(v.ver(), /fila-0\./);
    await v.pulsar(ESC, "\x1b[6~");
    assert.doesNotMatch(v.ver(), /fila-0\./);
    await v.pulsar("\x1b[5~");
    assert.match(v.ver(), /fila-0\./);
    await v.pulsar(ENTER, CTRL_R);
    assert.equal(v.cerrada(), true);
});

test("al recorrer la lista deprisa solo lee el primero y el último, y no repite", async () => {
    const archivos = Array.from({ length: 9 }, (_, i) => ({ ...A, ruta: `${i}.ts` }));
    const v = preparar(archivos);
    // Todas a la vez, sin que dé tiempo a leer.
    await Promise.all(Array.from({ length: 8 }, () => v.pulsar(ABAJO)));
    await v.pulsar("\x1b[A", ABAJO);
    assert.deepEqual(v.leidos, ["0.ts", "8.ts", "7.ts"]);
});

test("en una terminal estrecha la lista y el diff se turnan", async () => {
    const v = preparar([B, A], DIFFS);
    assert.doesNotMatch(v.ver(60), /uno/);
    await v.raton("click", 5, 4, 60);
    assert.match(v.ver(60), /1 - uno/);
    assert.doesNotMatch(v.ver(60), /Modified/);
    await v.pulsar(ESC);
    assert.match(v.ver(60), /Modified/);
});

test("el ratón elige un archivo, y la rueda mueve lo que tiene debajo", async () => {
    const lineas = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = preparar([A, B], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lineas], "b.ts": [] });
    await v.pulsar("\x1b[A");
    await v.raton("wheel", 60, 10, 100, 3);
    assert.match(v.ver(), /▌ src\/a\.ts/);
    assert.doesNotMatch(v.ver(), /fila-2\./);
    await v.raton("wheel", 5, 10, 100, 3);
    assert.match(v.ver(), /▌ b\.ts/);
    const fila = v.ver().split("\n").findIndex((linea) => linea.includes("src/a.ts"));
    await v.raton("click", 5, fila);
    assert.match(v.ver(), /▌ src\/a\.ts/);
    // Un título no se elige.
    await v.raton("click", 5, fila - 1);
    assert.match(v.ver(), /tab edit/);
    // En el diff, el teclado pasa a él.
    await v.raton("click", 60, 10);
    assert.match(v.ver(), /e edit/);
});

test("ninguna línea se sale del panel, tampoco en terminales mínimas", async () => {
    const larga = "x日".repeat(100);
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const [ancho, filas] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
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
    await v.pulsar(ENTER);
    assert.doesNotMatch(v.ver().split("\n").slice(1).join("\n"), /\+0/);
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

test("también se edita desde la lista con Tab y pulsando el botón", async () => {
    const borrado: Archivo = { ruta: "z.ts", tipo: "borrado", mas: 0, menos: 1 };
    const v = preparar([A, borrado], { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": [] });
    // Aún sin leer su diff.
    await v.pulsar("\t");
    assert.deepEqual(v.editados, [["src/a.ts", undefined]]);
    const boton = (texto: string) => v.ver().split("\n").at(-2)!.indexOf(texto);
    await v.raton("click", boton("tab edit"), 28);
    await v.raton("click", boton("scroll"), 28);
    assert.deepEqual(v.editados.slice(1), [["src/a.ts", 5]]);
    await v.pulsar(ENTER);
    await v.raton("click", boton("e edit"), 28);
    assert.equal(v.editados.length, 3);
    await v.pulsar(DERECHA);
    assert.doesNotMatch(v.ver(), /e edit/);
});
