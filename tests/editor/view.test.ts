import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/shared/language.ts";
import type { Resultado } from "../../src/shared/editor/disk.ts";
import { Editor } from "../../src/shared/editor/editor.ts";
import { Panel } from "../../src/extensions/editor/panel.ts";

afterEach(() => ponerIdioma("en"));

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => `«${texto}»`,
    bold: (texto: string) => texto,
} as any;
const ESC = "\x1b";
const ENTER = "\r";
const DERECHA = "\x1b[C";
const CTRL_S = "\x13";

function preparar(contenido: string, { filas = 30, linea }: { filas?: number; linea?: number } = {}) {
    const guardados: [string, boolean][] = [];
    const estado = { cerrado: false, resultado: { tipo: "guardado", bytes: Buffer.alloc(0) } as Resultado, disco: "del disco" };
    const editor = new Editor({
        ruta: "src/a.ts",
        contenido,
        linea,
        guardar: async (texto, forzar) => {
            guardados.push([texto, forzar]);
            return forzar ? { tipo: "guardado", bytes: Buffer.alloc(0) } : estado.resultado;
        },
        recargar: async () => estado.disco,
        colorear: (texto) => texto.split("\n").map((l) => `\x1b[38;2;1;2;3m${l}\x1b[39m`),
        copiar: () => {},
        theme: { ...theme, bg: (_c: string, texto: string) => texto },
        redibujar: () => {},
        cerrar: () => (estado.cerrado = true),
    });
    const panel = new Panel({ editor, filasTerminal: () => filas, borde: (texto) => texto });
    panel.focused = true;
    const crudo = (ancho = 80) => {
        const lineas = panel.render(ancho);
        for (const l of lineas) {
            assert.equal(visibleWidth(l), ancho, JSON.stringify(l));
        }
        return lineas;
    };
    return {
        editor,
        estado,
        guardados,
        crudo,
        ver: (ancho?: number) => crudo(ancho).map(stripTerminalSequences).join("\n"),
        pulsar: async (...teclas: string[]) => {
            for (const tecla of teclas) {
                editor.handleInput(tecla);
                await new Promise((seguir) => setImmediate(seguir));
            }
            editor.dispose();
        },
        raton: (type: TuiMouseEvent["type"], x: number, y: number) =>
            panel.handleMouse({ type, x, y, button: "left", height: crudo().length } as TuiMouseEvent),
    };
}

test("escribe, guarda y cierra sin preguntar", async () => {
    const v = preparar("uno\ndos\n");
    await v.pulsar("h", "i", ENTER, "\x1b[200~pegado\x1b[201~");
    assert.match(v.ver(), /src\/a\.ts ●[^]*1  hi[^]*2  pegadouno/);
    await v.pulsar(CTRL_S);
    assert.deepEqual(v.guardados, [["hi\npegadouno\ndos\n", false]]);
    assert.match(v.ver(), /Saved/);
    await v.pulsar(ESC);
    assert.equal(v.estado.cerrado, true);
});

test("al cerrar con cambios pregunta: seguir, descartar o guardar", async () => {
    const v = preparar("uno");
    await v.pulsar("x", ESC);
    assert.match(v.ver(), /unsaved changes +Save +Discard +Keep editing/);
    // Escape es seguir editando, y las letras no escriben con la pregunta delante.
    await v.pulsar("z", ESC, "y");
    assert.match(v.ver(), /xyuno/);
    await v.pulsar(ESC, DERECHA, ENTER);
    assert.equal(v.estado.cerrado, true);
    assert.deepEqual(v.guardados, []);

    const otro = preparar("uno");
    await otro.pulsar("x", ESC, ENTER);
    assert.deepEqual([otro.guardados, otro.estado.cerrado], [[["xuno", false]], true]);
});

test("si cambió por fuera no lo pisa: sobrescribir, recargar o seguir", async () => {
    const v = preparar("uno");
    v.estado.resultado = { tipo: "cambiado" };
    await v.pulsar("x", CTRL_S);
    assert.match(v.ver(), /changed outside[^]*Keep editing +Overwrite +Reload/);
    await v.pulsar(ENTER);
    assert.match(v.ver(), /xuno/);
    await v.pulsar(CTRL_S, DERECHA, ENTER);
    assert.deepEqual(v.guardados.at(-1), ["xuno", true]);
    assert.equal(v.editor.modificado, false);
    await v.pulsar("y", CTRL_S, DERECHA, DERECHA, ENTER);
    assert.match(v.ver(), /1  del disco/);
    assert.equal(v.editor.modificado, false);
});

test("lo que cambia por fuera se recarga solo si no hay cambios propios", async () => {
    const v = preparar("uno");
    v.editor.cambioFuera("dos");
    assert.match(v.ver(), /1  dos[^]*reloaded/);
    await v.pulsar("x");
    v.editor.cambioFuera("tres");
    assert.match(v.ver(), /1  xdos[^]*changed outside/);
});

test("un error al guardar no cierra ni pierde lo escrito", async () => {
    const v = preparar("uno");
    v.estado.resultado = { tipo: "error", mensaje: "EACCES\x1b[2J" };
    await v.pulsar("x", ESC, ENTER);
    assert.equal(v.estado.cerrado, false);
    assert.match(v.ver(), /xuno[^]*couldn't be saved: EACCES\\u001b/);
});

test("el ratón pone el cursor y arrastrando selecciona", async () => {
    const v = preparar("uno dos\ntres");
    v.ver();
    v.raton("press", 6 + 4, 3);
    v.raton("drag", 6 + 2, 4);
    v.raton("release", 6 + 2, 4);
    await v.pulsar("X");
    assert.match(v.ver(), /1  uno Xes/);
});

test("se abre en la línea pedida, y el cursor siempre está a la vista", async () => {
    const lineas = Array.from({ length: 300 }, (_, i) => `linea ${i + 1}`).join("\n");
    const v = preparar(lineas, { linea: 150 });
    assert.match(v.ver(), /150  linea 150/);
    await v.pulsar("\x1b[1;5F");
    assert.match(v.ver(), /300  linea 300/);
    v.editor.handleMouse({ type: "wheel", wheelDelta: -3 } as TuiMouseEvent);
    assert.doesNotMatch(v.ver(), /300  linea 300/);
});

test("nada se sale ni pinta la pantalla: anchos, controles, tamaños e idiomas", async () => {
    const contenido = `\t日本語${"x日".repeat(100)}\n\x1b[2J\u202e👩‍👩‍👧\r\n\n${"y".repeat(300)}`;
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (const ancho of [5, 13, 40, 81, 120]) {
            for (const filas of [3, 20, 60]) {
                const v = preparar(contenido, { filas });
                for (const teclas of [["\x1b[F"], ["\x1b[B", "\x1b[F"], ["\x1b[B", "\x1b[B"], ["x", ESC], ["\x01"]]) {
                    await v.pulsar(...teclas);
                    assert.ok(!v.crudo(ancho).join("").includes("\x1b[2J"));
                }
            }
        }
    }
});

test("conserva los colores de la línea alrededor del cursor", () => {
    const linea = preparar("\tabc").crudo().find((l) => l.includes("abc"))!;
    assert.match(linea, /\x1b\[7m {4}\x1b\[27m\x1b\[38;2;1;2;3mabc/);
});
