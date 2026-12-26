import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import type { Arbol, Archivo } from "../../src/comun/cambios.ts";
import { Editor } from "../../src/comun/editor/editor.ts";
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

const arbol = (archivos: Archivo[], nombre = "recetas", rama = "main"): Arbol => ({
    nombre, rama, cambios: { raiz: `/r/${nombre}`, base: "x", archivos },
});

function preparar(
    lista: Archivo[] | Arbol[],
    diffs: Record<string, string[] | undefined> = {},
    filas = 30,
    inicial?: string,
    // Lo que contienen al editarlos; sin él, no se pueden abrir.
    contenido?: string,
) {
    const deArboles = lista.length > 0 && "cambios" in lista[0]!;
    const arboles = deArboles ? (lista as Arbol[]) : [arbol(lista as Archivo[])];
    const estado = { arboles, guardado: "", soltados: 0, siempre: false };
    let cerrada = false;
    const leidos: string[] = [];
    const copiados: string[] = [];
    const editados: [string, number | undefined][] = [];
    const enElSuyo: [string, number | undefined][] = [];
    const vista = new Vista({
        arboles,
        inicial,
        abrirEditor: async ({ archivo, ruta }, linea, cerrar) => {
            editados.push([archivo.ruta, linea]);
            if (contenido === undefined) {
                return "no se abre";
            }
            const editor = new Editor({
                ruta,
                contenido,
                linea,
                guardar: async (texto) => {
                    estado.guardado = texto;
                    return { tipo: "guardado", bytes: Buffer.alloc(0) };
                },
                recargar: async () => undefined,
                colorear: () => [],
                copiar: () => {},
                theme,
                redibujar: () => {},
                cerrar,
            });
            return {
                editor,
                soltar: () => {
                    estado.soltados++;
                    editor.dispose();
                },
            };
        },
        releer: async () => estado.arboles,
        leerDiff: async ({ archivo: { ruta } }) => {
            leidos.push(ruta);
            return diffs[ruta];
        },
        colorear: () => [],
        copiar: (texto) => copiados.push(texto),
        theme,
        filasTerminal: () => filas,
        borde: (texto) => texto,
        redibujar: () => {},
        abrirLazygit: () => {},
        abrirEnElSuyo: ({ archivo }, linea) => enElSuyo.push([archivo.ruta, linea]),
        siempreEnElSuyo: () => estado.siempre,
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
        enElSuyo,
        estado,
        vista,
        leidos,
        copiados,
        raton: async (type: "press" | "drag" | "click" | "wheel", x: number, y: number, ancho = 100, wheelDelta?: number) => {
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

test("la rama y la carpeta con sus archivos y, al lado, el diff del elegido", async () => {
    const v = preparar([A, B], DIFFS);
    assert.match(v.ver(), /■ CHANGES · 1 worktree ─+ 2 files · \+11 -1 ─╮/);
    assert.match(v.ver(), /│ Reading…/);
    // Cualquier tecla da tiempo a leerlo.
    await v.pulsar("\x1b[A");
    const lista = v.ver();
    assert.match(lista, /│ main · recetas +│[^]*▌ M src\/a\.ts +\+2 -1 │[^]*A b\.ts +\+9 -0/);
    assert.match(lista, /│ M src\/a\.ts +\+2 -1 │\n[^]*│ 1 - uno[^]*│ 1 \+ dos[^]*│ 2 \+ tres[^]*1\/2/);
    await v.pulsar(ABAJO);
    assert.match(v.ver(), /│ A b\.ts [^]*No line changed[^]*▌ A b\.ts[^]*2\/2/);
    // No hay más archivos.
    await v.pulsar(ABAJO);
    assert.match(v.ver(), /2\/2/);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
});

test("Enter pasa el teclado al diff, con sus teclas, y Esc lo devuelve", async () => {
    const v = preparar([A, B], DIFFS);
    await v.pulsar(ENTER, DERECHA);
    assert.match(v.ver(), /▌ M src[^]*1\/2/);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), false);
    // Las letras vuelven a ser de la búsqueda.
    await v.pulsar("e");
    assert.deepEqual(v.editados, []);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
});

test("buscar cambia la lista y el diff", async () => {
    const v = preparar([A, B], DIFFS);
    await v.pulsar("b", ".");
    assert.doesNotMatch(v.ver(), /a\.ts/);
    assert.match(v.ver(), /▌ A b\.ts[^]*1\/1/);
    await v.pulsar("z", ENTER, "\t");
    assert.match(v.ver(), /No matching files/);
    assert.deepEqual(v.editados, []);
});

test("se desplaza sin pasarse, también desde la lista, y Ctrl+R cierra desde el diff", async () => {
    const lineas = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = preparar([A], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lineas] });
    await v.pulsar(ENTER);
    v.ver();
    await v.pulsar(...Array(25).fill(ABAJO));
    assert.doesNotMatch(v.ver(), /fila-0\./);
    assert.match(v.ver(), /fila-1\./);
    await v.pulsar("\x1b[1;5F");
    assert.match(v.ver(), /fila-59\./);
    await v.pulsar("\x1b[1;5H");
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
    const v = preparar([A, B], DIFFS);
    assert.doesNotMatch(v.ver(60), /uno/);
    await v.raton("click", 5, 4, 60);
    assert.match(v.ver(60), /1 - uno/);
    assert.doesNotMatch(v.ver(60), /recetas/);
    await v.pulsar(ESC);
    assert.match(v.ver(60), /recetas/);
});

test("el ratón elige un archivo, y la rueda mueve lo que tiene debajo", async () => {
    const lineas = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = preparar([A, B], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lineas], "b.ts": [] });
    await v.pulsar("\x1b[A");
    await v.raton("wheel", 60, 10, 100, 3);
    assert.match(v.ver(), /▌ M src\/a\.ts/);
    assert.doesNotMatch(v.ver(), /fila-2\./);
    await v.raton("wheel", 5, 10, 100, 3);
    assert.match(v.ver(), /▌ A b\.ts/);
    const fila = v.ver().split("\n").findIndex((linea) => linea.includes("src/a.ts"));
    await v.raton("click", 5, fila);
    assert.match(v.ver(), /▌ M src\/a\.ts/);
    // Un título no se elige.
    await v.raton("click", 5, fila - 1);
    assert.match(v.ver(), /tab edit/);
    // En el diff, el teclado pasa a él.
    await v.raton("press", 60, 10);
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
    const v = preparar([B, A, borrado], diffs, 30, join("/r/recetas/src/a.ts"));
    // La primera tecla da tiempo a leer el diff.
    await v.pulsar("\x1b[A", "e");
    assert.deepEqual(v.editados, [["src/a.ts", 5]]);
    // Un archivo borrado no se puede editar.
    assert.match(v.ver(), /no se abre/);
    await v.pulsar(ESC);
    assert.equal(v.cerrada(), true);
    const otra = preparar([B, A, borrado], diffs, 30, join("/r/recetas/z.ts"));
    await otra.pulsar("\x1b[A", "e");
    assert.match(otra.ver(), /1 - x/);
    assert.deepEqual(otra.editados, []);
});

test("también se edita desde la lista con Tab y pulsando el botón", async () => {
    const borrado: Archivo = { ruta: "z.ts", tipo: "borrado", mas: 0, menos: 1 };
    const v = preparar([A, borrado], { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": [] });
    // Aún sin leer su diff.
    await v.pulsar("\t");
    assert.deepEqual(v.editados, [["src/a.ts", undefined]]);
    await v.pulsar(ABAJO, "\x1b[A");
    const boton = (texto: string) => v.ver().split("\n").at(-2)!.indexOf(texto);
    await v.raton("click", boton("tab edit"), 28);
    await v.pulsar(ABAJO, "\x1b[A");
    await v.raton("click", boton("scroll"), 28);
    assert.deepEqual(v.editados.slice(1), [["src/a.ts", 5]]);
    await v.pulsar(ENTER);
    await v.raton("click", boton("e edit"), 28);
    assert.equal(v.editados.length, 3);
    await v.pulsar(ESC, ABAJO, ENTER);
    assert.doesNotMatch(v.ver(), /e edit/);
});

test("enseña todos los worktrees, y buscar deja los que coinciden", async () => {
    const v = preparar([arbol([], "recetas", "main"), arbol([A, B], "recetas-dev", "dev")], DIFFS);
    assert.match(v.ver(), /CHANGES · 2 worktrees/);
    assert.match(v.ver(), /│ main · recetas +no changes │[^]*│ dev · recetas-dev +│[^]*▌ M src/);
    await v.pulsar("b", ".");
    assert.doesNotMatch(v.ver(), /main · recetas |a\.ts/);
    assert.match(v.ver(), /dev · recetas-dev/);
    ponerIdioma("es");
    assert.match(preparar([arbol([A], "x".repeat(60), "y".repeat(60))]).ver(), /CAMBIOS · 1 worktree /);
});

test("edita en el sitio del diff, y al cerrar vuelve con lo guardado", async () => {
    const v = preparar([A, B], DIFFS, 30, undefined, "uno\ndos");
    await v.pulsar(ENTER, "e");
    // La lista sigue ahí, y las teclas son del editor.
    assert.match(v.ver(), /main · recetas +│ 1 {2}uno +│\n│ ▌ M src\/a\.ts +\+2 -1 │ 2 {2}dos/);
    assert.match(v.ver(), /ctrl\+s save/);
    await v.pulsar("e", CTRL_R);
    assert.equal(v.cerrada(), false);
    assert.match(v.ver(), /●/);
    await v.pulsar("\x13");
    assert.match(v.estado.guardado, /^e?uno\ne?dos$/);
    v.estado.arboles = [arbol([{ ...A, mas: 7 }, B])];
    await v.pulsar(ESC);
    assert.equal(v.estado.soltados, 1);
    assert.match(v.ver(), /▌ M src\/a\.ts +\+7 -1/);
    // Se lee otra vez su diff, y el teclado sigue en él.
    assert.deepEqual(v.leidos, ["src/a.ts", "src/a.ts"]);
    assert.match(v.ver(), /e edit/);
});

test("ir a otro archivo con cambios sin guardar pregunta, y sin ellos va", async () => {
    const v = preparar([A, B], DIFFS, 30, undefined, "uno\ndos");
    const filaDe = (texto: string) => v.ver().split("\n").findIndex((linea) => linea.includes(texto));
    await v.pulsar("\t", "x");
    await v.raton("click", 6, filaDe("A b.ts"));
    assert.match(v.ver(), /You have unsaved changes/);
    assert.match(v.ver(), /▌ M src/);
    // El botón del pie que descarta.
    await v.raton("click", v.ver().split("\n").at(-2)!.indexOf("Discard"), 28);
    assert.equal(v.estado.soltados, 1);
    await v.pulsar("\t");
    await v.raton("click", 6, filaDe("A b.ts"));
    assert.match(v.ver(), /▌ A b\.ts/);
    assert.equal(v.estado.soltados, 2);
    assert.equal(v.estado.guardado, "");
});

test("si al editar un archivo se queda sin cambios, elige el siguiente, y al cerrarse suelta el editor", async () => {
    const v = preparar([A, B], DIFFS, 30, undefined, "uno");
    await v.pulsar("\t");
    v.estado.arboles = [arbol([B])];
    await v.pulsar(ESC);
    assert.match(v.ver(), /▌ A b\.ts[^]*1\/1/);
    await v.pulsar("\t");
    v.estado.arboles = [arbol([])];
    await v.pulsar(ESC);
    assert.match(v.ver(), /recetas +no changes/);
    const otra = preparar([A], DIFFS, 30, undefined, "uno");
    await otra.pulsar("\t");
    otra.vista.dispose();
    assert.equal(otra.estado.soltados, 1);
});

test("con el editor abierto tampoco se sale nada", async () => {
    for (const [ancho, filas] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
        const v = preparar([A], DIFFS, filas, undefined, `${"x日".repeat(90)}\n\tdos`);
        v.ver(ancho);
        await v.pulsar("\t", "a");
        v.ver(ancho);
        await v.pulsar(ESC);
        v.ver(ancho);
    }
});

const ENTERO = {
    "src/a.ts": ["@@ -1,6 +1,6 @@", " cero", "-uno", "+UNO", " dos", " \ttres", "+cuatro", "-cinco"],
};
const SHIFT_ABAJO = "\x1b[1;2B";

test("se mueve por el archivo entero, señala con shift, copia y salta entre cambios", async () => {
    const v = preparar([A], ENTERO);
    await v.pulsar(ENTER, ABAJO);
    // Empieza en el primer cambio.
    await v.pulsar("\x1b[A", SHIFT_ABAJO, SHIFT_ABAJO, "\x03");
    assert.deepEqual(v.copiados, ["uno\nUNO\n"]);
    // Esc quita primero lo señalado.
    await v.pulsar(ESC);
    assert.match(v.ver(), /e edit/);
    await v.pulsar("]", "e");
    assert.deepEqual(v.editados, [["src/a.ts", 5]]);
    // Desde una línea eliminada, la siguiente que queda.
    await v.pulsar("[", "e");
    assert.deepEqual(v.editados[1], ["src/a.ts", 2]);
    await v.pulsar(ESC, ESC);
    assert.equal(v.cerrada(), true);
});

test("arrastrar señala, y un clic lleva el cursor", async () => {
    const v = preparar([A], ENTERO);
    await v.pulsar("\x1b[A");
    const texto = v.ver().split("\n");
    const fila = texto.findIndex((linea) => linea.includes("- uno"));
    const col = texto[fila]!.indexOf("uno");
    await v.raton("press", col + 1, fila);
    await v.raton("drag", col + 2, fila + 1);
    await v.pulsar("\x03");
    assert.deepEqual(v.copiados, ["no\nUN"]);
    await v.raton("press", col, fila);
    await v.pulsar("\x03");
    // Sin nada señalado, ctrl+c vuelve a la lista.
    assert.match(v.ver(), /tab edit/);
});

test("ctrl+e abre el archivo en el editor del usuario, y con «siempre» también las demás", async () => {
    const p = preparar([A, B]);
    assert.match(p.ver(150), /tab edit +ctrl\+e my editor/);
    await p.pulsar("\x05");
    assert.deepEqual(p.enElSuyo.map(([ruta]) => ruta), [A.ruta]);
    assert.deepEqual(p.editados, []);
    p.vista.avisar("no se pudo");
    assert.match(p.ver(), /no se pudo/);

    p.estado.siempre = true;
    await p.pulsar("\t");
    assert.equal(p.enElSuyo.length, 2);
    assert.deepEqual(p.editados, []);
    assert.doesNotMatch(p.ver(150), /my editor/);
});

test("lo borrado no se abre en ningún editor", async () => {
    const p = preparar([{ ruta: "c.ts", tipo: "borrado", mas: 0, menos: 3 }]);
    await p.pulsar("\x05");
    assert.deepEqual(p.enElSuyo, []);
});
