import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import type { Result } from "../../src/shared/editor/disk.ts";
import { Editor } from "../../src/shared/editor/editor.ts";
import { Panel } from "../../src/extensions/editor/panel.ts";

afterEach(() => setLanguage("en"));

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => `«${text}»`,
    bold: (text: string) => text,
} as any;
const ESC = "\x1b";
const ENTER = "\r";
const RIGHT = "\x1b[C";
const CTRL_S = "\x13";

function prepare(content: string, { rows = 30, line }: { rows?: number; line?: number } = {}) {
    const savedItems: [string, boolean][] = [];
    const status = { isClosed: false, result: { kind: "saved", bytes: Buffer.alloc(0) } as Result, disk: "del disco" };
    const editor = new Editor({
        path: "src/a.ts",
        content,
        line,
        save: async (text, force) => {
            savedItems.push([text, force]);
            return force ? { kind: "saved", bytes: Buffer.alloc(0) } : status.result;
        },
        reload: async () => status.disk,
        colorize: (text) => text.split("\n").map((l) => `\x1b[38;2;1;2;3m${l}\x1b[39m`),
        copy: () => {},
        theme: { ...theme, bg: (_c: string, text: string) => text },
        redraw: () => {},
        close: () => (status.isClosed = true),
    });
    const panel = new Panel({ editor, terminalRows: () => rows, border: (text) => text });
    panel.focused = true;
    const raw = (width = 80) => {
        const lines = panel.render(width);
        for (const l of lines) {
            assert.equal(visibleWidth(l), width, JSON.stringify(l));
        }
        return lines;
    };
    return {
        editor,
        status,
        savedItems,
        raw,
        see: (width?: number) => raw(width).map(stripTerminalSequences).join("\n"),
        press: async (...keys: string[]) => {
            for (const key of keys) {
                editor.handleInput(key);
                await new Promise((follow) => setImmediate(follow));
            }
            editor.dispose();
        },
        mouse: (type: TuiMouseEvent["type"], x: number, y: number) =>
            panel.handleMouse({ type, x, y, button: "left", height: raw().length } as TuiMouseEvent),
    };
}

test("escribe, guarda y cierra sin preguntar", async () => {
    const v = prepare("uno\ndos\n");
    await v.press("h", "i", ENTER, "\x1b[200~pegado\x1b[201~");
    assert.match(v.see(), /src\/a\.ts ●[^]*1  hi[^]*2  pegadouno/);
    await v.press(CTRL_S);
    assert.deepEqual(v.savedItems, [["hi\npegadouno\ndos\n", false]]);
    assert.match(v.see(), /Saved/);
    await v.press(ESC);
    assert.equal(v.status.isClosed, true);
});

test("al cerrar con cambios pregunta: seguir, descartar o guardar", async () => {
    const v = prepare("uno");
    await v.press("x", ESC);
    assert.match(v.see(), /unsaved changes +Save +Discard +Keep editing/);
    // Escape es seguir editando, y las letras no escriben con la pregunta delante.
    await v.press("z", ESC, "y");
    assert.match(v.see(), /xyuno/);
    await v.press(ESC, RIGHT, ENTER);
    assert.equal(v.status.isClosed, true);
    assert.deepEqual(v.savedItems, []);

    const other = prepare("uno");
    await other.press("x", ESC, ENTER);
    assert.deepEqual([other.savedItems, other.status.isClosed], [[["xuno", false]], true]);
});

test("si cambió por fuera no lo pisa: sobrescribir, recargar o seguir", async () => {
    const v = prepare("uno");
    v.status.result = { kind: "changed" };
    await v.press("x", CTRL_S);
    assert.match(v.see(), /changed outside[^]*Keep editing +Overwrite +Reload/);
    await v.press(ENTER);
    assert.match(v.see(), /xuno/);
    await v.press(CTRL_S, RIGHT, ENTER);
    assert.deepEqual(v.savedItems.at(-1), ["xuno", true]);
    assert.equal(v.editor.modified, false);
    await v.press("y", CTRL_S, RIGHT, RIGHT, ENTER);
    assert.match(v.see(), /1  del disco/);
    assert.equal(v.editor.modified, false);
});

test("lo que cambia por fuera se recarga solo si no hay cambios propios", async () => {
    const v = prepare("uno");
    v.editor.externalChange("dos");
    assert.match(v.see(), /1  dos[^]*reloaded/);
    await v.press("x");
    v.editor.externalChange("tres");
    assert.match(v.see(), /1  xdos[^]*changed outside/);
});

test("un error al guardar no cierra ni pierde lo escrito", async () => {
    const v = prepare("uno");
    v.status.result = { kind: "error", message: "EACCES\x1b[2J" };
    await v.press("x", ESC, ENTER);
    assert.equal(v.status.isClosed, false);
    assert.match(v.see(), /xuno[^]*couldn't be saved: EACCES\\u001b/);
});

test("el ratón pone el cursor y arrastrando selecciona", async () => {
    const v = prepare("uno dos\ntres");
    v.see();
    v.mouse("press", 6 + 4, 3);
    v.mouse("drag", 6 + 2, 4);
    v.mouse("release", 6 + 2, 4);
    await v.press("X");
    assert.match(v.see(), /1  uno Xes/);
});

test("se abre en la línea pedida, y el cursor siempre está a la vista", async () => {
    const lines = Array.from({ length: 300 }, (_, i) => `linea ${i + 1}`).join("\n");
    const v = prepare(lines, { line: 150 });
    assert.match(v.see(), /150  linea 150/);
    await v.press("\x1b[1;5F");
    assert.match(v.see(), /300  linea 300/);
    v.editor.handleMouse({ type: "wheel", wheelDelta: -3 } as TuiMouseEvent);
    assert.doesNotMatch(v.see(), /300  linea 300/);
});

test("nada se sale ni pinta la pantalla: anchos, controles, tamaños e idiomas", async () => {
    const content = `\t日本語${"x日".repeat(100)}\n\x1b[2J\u202e👩‍👩‍👧\r\n\n${"y".repeat(300)}`;
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const width of [5, 13, 40, 81, 120]) {
            for (const rows of [3, 20, 60]) {
                const v = prepare(content, { rows });
                for (const keys of [["\x1b[F"], ["\x1b[B", "\x1b[F"], ["\x1b[B", "\x1b[B"], ["x", ESC], ["\x01"]]) {
                    await v.press(...keys);
                    assert.ok(!v.raw(width).join("").includes("\x1b[2J"));
                }
            }
        }
    }
});

test("conserva los colores de la línea alrededor del cursor", () => {
    const line = prepare("\tabc").raw().find((l) => l.includes("abc"))!;
    assert.match(line, /\x1b\[7m {4}\x1b\[27m\x1b\[38;2;1;2;3mabc/);
});
