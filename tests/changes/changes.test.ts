import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import type { Tree, File } from "../../src/shared/changes.ts";
import { Editor } from "../../src/shared/editor/editor.ts";
import { setLanguage } from "../../src/shared/language.ts";
import { changes } from "../../src/extensions/changes/index.ts";
import { texts } from "../../src/extensions/changes/texts.ts";
import { View } from "../../src/extensions/changes/view.ts";

afterEach(() => setLanguage("en"));

const ENTER = "\r";
const ESC = "\x1b";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const CTRL_R = "\x12";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    bold: (text: string) => text,
} as any;

const tree = (files: File[], name = "recetas", branch = "main"): Tree => ({
    name, branch, changes: { root: `/r/${name}`, base: "x", files },
});

function prepare(
    list: File[] | Tree[],
    diffs: Record<string, string[] | undefined> = {},
    rows = 30,
    initial?: string,
    // Lo que contienen al editarlos; sin él, no se pueden abrir.
    content?: string,
) {
    const fromTrees = list.length > 0 && "changes" in list[0]!;
    const trees = fromTrees ? (list as Tree[]) : [tree(list as File[])];
    const status = { trees, saved: "", released: 0, always: false };
    let closed = false;
    const readItems: string[] = [];
    const copiedItems: string[] = [];
    const edited: [string, number | undefined][] = [];
    const inItsOwn: [string, number | undefined][] = [];
    const view = new View({
        trees,
        initial,
        openEditor: async ({ file, path }, line, close) => {
            edited.push([file.path, line]);
            if (content === undefined) {
                return "no se abre";
            }
            const editor = new Editor({
                path,
                content,
                line,
                save: async (text) => {
                    status.saved = text;
                    return { kind: "saved", bytes: Buffer.alloc(0) };
                },
                reload: async () => undefined,
                colorize: () => [],
                copy: () => {},
                theme,
                redraw: () => {},
                close,
            });
            return {
                editor,
                release: () => {
                    status.released++;
                    editor.dispose();
                },
            };
        },
        reread: async () => status.trees,
        readDiff: async ({ file: { path } }) => {
            readItems.push(path);
            return diffs[path];
        },
        colorize: () => [],
        copy: (text) => copiedItems.push(text),
        theme,
        terminalRows: () => rows,
        border: (text) => text,
        redraw: () => {},
        openLazygit: () => {},
        openInItsOwn: ({ file }, line) => inItsOwn.push([file.path, line]),
        alwaysInItsOwn: () => status.always,
        close: () => (closed = true),
    });
    const see = (width = 100) => {
        const lines = view.render(width);
        // A pantalla completa.
        assert.equal(lines.length, Math.max(4, rows));
        for (const line of lines) {
            assert.equal(visibleWidth(line), width, JSON.stringify(line));
        }
        return lines.map(stripTerminalSequences).join("\n");
    };
    return {
        see,
        closed: () => closed,
        edited,
        inItsOwn,
        status,
        view,
        readItems,
        copiedItems,
        mouse: async (type: "press" | "drag" | "click" | "wheel", x: number, y: number, width = 100, wheelDelta?: number) => {
            const height = view.render(width).length;
            view.handleMouse({ type, button: "left", x, y, height, wheelDelta } as TuiMouseEvent);
            await new Promise((follow) => setImmediate(follow));
        },
        press: async (...keys: string[]) => {
            for (const key of keys) {
                view.handleInput(key);
                await new Promise((follow) => setImmediate(follow));
            }
        },
    };
}

const A: File = { path: "src/a.ts", kind: "modified", more: 2, less: 1 };
const B: File = { path: "b.ts", kind: "added", more: 9, less: 0, untracked: true };

const DIFFS = { "src/a.ts": ["@@ -1 +1,2 @@", "-uno", "+dos", "+tres"], "b.ts": [] };

test("la rama y la carpeta con sus archivos y, al lado, el diff del elegido", async () => {
    const v = prepare([A, B], DIFFS);
    assert.match(v.see(), /■ CHANGES · 1 worktree ─+ 2 files · \+11 -1 ─╮/);
    assert.match(v.see(), /│ Reading…/);
    // Cualquier tecla da tiempo a leerlo.
    await v.press("\x1b[A");
    const list = v.see();
    assert.match(list, /│ main · recetas +│[^]*▌ M src\/a\.ts +\+2 -1 │[^]*A b\.ts +\+9 -0/);
    assert.match(list, /│ M src\/a\.ts +\+2 -1 │\n[^]*│ 1 - uno[^]*│ 1 \+ dos[^]*│ 2 \+ tres[^]*1\/2/);
    await v.press(DOWN);
    assert.match(v.see(), /│ A b\.ts [^]*No line changed[^]*▌ A b\.ts[^]*2\/2/);
    // No hay más archivos.
    await v.press(DOWN);
    assert.match(v.see(), /2\/2/);
    await v.press(ESC);
    assert.equal(v.closed(), true);
});

test("Enter pasa el teclado al diff, con sus teclas, y Esc lo devuelve", async () => {
    const v = prepare([A, B], DIFFS);
    await v.press(ENTER, RIGHT);
    assert.match(v.see(), /▌ M src[^]*1\/2/);
    await v.press(ESC);
    assert.equal(v.closed(), false);
    // Las letras vuelven a ser de la búsqueda.
    await v.press("e");
    assert.deepEqual(v.edited, []);
    await v.press(ESC);
    assert.equal(v.closed(), true);
});

test("buscar cambia la lista y el diff", async () => {
    const v = prepare([A, B], DIFFS);
    await v.press("b", ".");
    assert.doesNotMatch(v.see(), /a\.ts/);
    assert.match(v.see(), /▌ A b\.ts[^]*1\/1/);
    await v.press("z", ENTER, "\t");
    assert.match(v.see(), /No matching files/);
    assert.deepEqual(v.edited, []);
});

test("se desplaza sin pasarse, también desde la lista, y Ctrl+R cierra desde el diff", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = prepare([A], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lines] });
    await v.press(ENTER);
    v.see();
    await v.press(...Array(25).fill(DOWN));
    assert.doesNotMatch(v.see(), /fila-0\./);
    assert.match(v.see(), /fila-1\./);
    await v.press("\x1b[1;5F");
    assert.match(v.see(), /fila-59\./);
    await v.press("\x1b[1;5H");
    assert.match(v.see(), /fila-0\./);
    await v.press(ESC, "\x1b[6~");
    assert.doesNotMatch(v.see(), /fila-0\./);
    await v.press("\x1b[5~");
    assert.match(v.see(), /fila-0\./);
    await v.press(ENTER, CTRL_R);
    assert.equal(v.closed(), true);
});

test("al recorrer la lista deprisa solo lee el primero y el último, y no repite", async () => {
    const files = Array.from({ length: 9 }, (_, i) => ({ ...A, path: `${i}.ts` }));
    const v = prepare(files);
    // Todas a la vez, sin que dé tiempo a leer.
    await Promise.all(Array.from({ length: 8 }, () => v.press(DOWN)));
    await v.press("\x1b[A", DOWN);
    assert.deepEqual(v.readItems, ["0.ts", "8.ts", "7.ts"]);
});

test("en una terminal estrecha la lista y el diff se turnan", async () => {
    const v = prepare([A, B], DIFFS);
    assert.doesNotMatch(v.see(60), /uno/);
    await v.mouse("click", 5, 4, 60);
    assert.match(v.see(60), /1 - uno/);
    assert.doesNotMatch(v.see(60), /recetas/);
    await v.press(ESC);
    assert.match(v.see(60), /recetas/);
});

test("el ratón elige un archivo, y la rueda mueve lo que tiene debajo", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `+fila-${i}.`);
    const v = prepare([A, B], { "src/a.ts": ["@@ -0,0 +1,60 @@", ...lines], "b.ts": [] });
    await v.press("\x1b[A");
    await v.mouse("wheel", 60, 10, 100, 3);
    assert.match(v.see(), /▌ M src\/a\.ts/);
    assert.doesNotMatch(v.see(), /fila-2\./);
    await v.mouse("wheel", 5, 10, 100, 3);
    assert.match(v.see(), /▌ A b\.ts/);
    const row = v.see().split("\n").findIndex((line) => line.includes("src/a.ts"));
    await v.mouse("click", 5, row);
    assert.match(v.see(), /▌ M src\/a\.ts/);
    // Un título no se elige.
    await v.mouse("click", 5, row - 1);
    assert.match(v.see(), /tab edit/);
    // En el diff, el teclado pasa a él.
    await v.mouse("press", 60, 10);
    assert.match(v.see(), /e edit/);
});

test("ninguna línea se sale del panel, tampoco en terminales mínimas", async () => {
    const longOne = "x日".repeat(100);
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const [width, rows] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
            const file = { ...A, path: `carpeta/${longOne}.ts` };
            const v = prepare([file], { [file.path]: ["@@ -1 +1 @@ " + longOne, `+${longOne}`] }, rows);
            v.see(width);
            await v.press(ENTER);
            v.see(width);
        }
    }
});

test("dice por qué no se ve el contenido", async () => {
    const v = prepare([{ ...A, opaque: true, more: 0, less: 0 }]);
    await v.press(ENTER);
    assert.doesNotMatch(v.see().split("\n").slice(1).join("\n"), /\+0/);
    assert.match(v.see(), /binary/);
});

test("sin cambios o sin git avisa en vez de abrir", async () => {
    const commands = new Map<string, any>();
    const notices: string[] = [];
    let code = 1;
    changes({
        on() {},
        events: { on() {} },
        registerCommand: (name: string, options: unknown) => commands.set(name, options),
        exec: async (_c: string, args: string[]) => ({
            code: code,
            stdout: args.includes("rev-parse") ? "/repo\n" : "",
        }),
    } as unknown as ExtensionAPI);
    const ctx = { cwd: "/repo", mode: "print", ui: { notify: (text: string) => notices.push(text) } };
    const { handler } = commands.get("qode:changes");
    await handler("", ctx);
    code = 0;
    await handler("", ctx);
    assert.deepEqual(notices, [texts().noGit, texts().noChanges]);
});

test("se puede abrir ya en un archivo, y «e» lo edita por su primer cambio", async () => {
    const deleted: File = { path: "z.ts", kind: "deleted", more: 0, less: 1 };
    const diffs = { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": ["@@ -1 +0,0 @@", "-x"] };
    const v = prepare([B, A, deleted], diffs, 30, join("/r/recetas/src/a.ts"));
    // La primera tecla da tiempo a leer el diff.
    await v.press("\x1b[A", "e");
    assert.deepEqual(v.edited, [["src/a.ts", 5]]);
    // Un archivo borrado no se puede editar.
    assert.match(v.see(), /no se abre/);
    await v.press(ESC);
    assert.equal(v.closed(), true);
    const another = prepare([B, A, deleted], diffs, 30, join("/r/recetas/z.ts"));
    await another.press("\x1b[A", "e");
    assert.match(another.see(), /1 - x/);
    assert.deepEqual(another.edited, []);
});

test("también se edita desde la lista con Tab y pulsando el botón", async () => {
    const deleted: File = { path: "z.ts", kind: "deleted", more: 0, less: 1 };
    const v = prepare([A, deleted], { "src/a.ts": ["@@ -4 +4,2 @@", " igual", "+dos"], "z.ts": [] });
    // Aún sin leer su diff.
    await v.press("\t");
    assert.deepEqual(v.edited, [["src/a.ts", undefined]]);
    await v.press(DOWN, "\x1b[A");
    const button = (text: string) => v.see().split("\n").at(-2)!.indexOf(text);
    await v.mouse("click", button("tab edit"), 28);
    await v.press(DOWN, "\x1b[A");
    await v.mouse("click", button("scroll"), 28);
    assert.deepEqual(v.edited.slice(1), [["src/a.ts", 5]]);
    await v.press(ENTER);
    await v.mouse("click", button("e edit"), 28);
    assert.equal(v.edited.length, 3);
    await v.press(ESC, DOWN, ENTER);
    assert.doesNotMatch(v.see(), /e edit/);
});

test("enseña todos los worktrees, y buscar deja los que coinciden", async () => {
    const v = prepare([tree([], "recetas", "main"), tree([A, B], "recetas-dev", "dev")], DIFFS);
    assert.match(v.see(), /CHANGES · 2 worktrees/);
    assert.match(v.see(), /│ main · recetas +no changes │[^]*│ dev · recetas-dev +│[^]*▌ M src/);
    await v.press("b", ".");
    assert.doesNotMatch(v.see(), /main · recetas |a\.ts/);
    assert.match(v.see(), /dev · recetas-dev/);
    setLanguage("es");
    assert.match(prepare([tree([A], "x".repeat(60), "y".repeat(60))]).see(), /CAMBIOS · 1 worktree /);
});

test("edita en el sitio del diff, y al cerrar vuelve con lo guardado", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "uno\ndos");
    await v.press(ENTER, "e");
    // La lista sigue ahí, y las teclas son del editor.
    assert.match(v.see(), /main · recetas +│ 1 {2}uno +│\n│ ▌ M src\/a\.ts +\+2 -1 │ 2 {2}dos/);
    assert.match(v.see(), /ctrl\+s save/);
    await v.press("e", CTRL_R);
    assert.equal(v.closed(), false);
    assert.match(v.see(), /●/);
    await v.press("\x13");
    assert.match(v.status.saved, /^e?uno\ne?dos$/);
    v.status.trees = [tree([{ ...A, more: 7 }, B])];
    await v.press(ESC);
    assert.equal(v.status.released, 1);
    assert.match(v.see(), /▌ M src\/a\.ts +\+7 -1/);
    // Se lee otra vez su diff, y el teclado sigue en él.
    assert.deepEqual(v.readItems, ["src/a.ts", "src/a.ts"]);
    assert.match(v.see(), /e edit/);
});

test("ir a otro archivo con cambios sin guardar pregunta, y sin ellos va", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "uno\ndos");
    const rowOf = (text: string) => v.see().split("\n").findIndex((line) => line.includes(text));
    await v.press("\t", "x");
    await v.mouse("click", 6, rowOf("A b.ts"));
    assert.match(v.see(), /You have unsaved changes/);
    assert.match(v.see(), /▌ M src/);
    // El botón del pie que descarta.
    await v.mouse("click", v.see().split("\n").at(-2)!.indexOf("Discard"), 28);
    assert.equal(v.status.released, 1);
    await v.press("\t");
    await v.mouse("click", 6, rowOf("A b.ts"));
    assert.match(v.see(), /▌ A b\.ts/);
    assert.equal(v.status.released, 2);
    assert.equal(v.status.saved, "");
});

test("si al editar un archivo se queda sin cambios, elige el siguiente, y al cerrarse suelta el editor", async () => {
    const v = prepare([A, B], DIFFS, 30, undefined, "uno");
    await v.press("\t");
    v.status.trees = [tree([B])];
    await v.press(ESC);
    assert.match(v.see(), /▌ A b\.ts[^]*1\/1/);
    await v.press("\t");
    v.status.trees = [tree([])];
    await v.press(ESC);
    assert.match(v.see(), /recetas +no changes/);
    const another = prepare([A], DIFFS, 30, undefined, "uno");
    await another.press("\t");
    another.view.dispose();
    assert.equal(another.status.released, 1);
});

test("con el editor abierto tampoco se sale nada", async () => {
    for (const [width, rows] of [[200, 50], [80, 20], [30, 10], [13, 5]] as const) {
        const v = prepare([A], DIFFS, rows, undefined, `${"x日".repeat(90)}\n\tdos`);
        v.see(width);
        await v.press("\t", "a");
        v.see(width);
        await v.press(ESC);
        v.see(width);
    }
});

const WHOLE = {
    "src/a.ts": ["@@ -1,6 +1,6 @@", " cero", "-uno", "+UNO", " dos", " \ttres", "+cuatro", "-cinco"],
};
const SHIFT_DOWN = "\x1b[1;2B";

test("se mueve por el archivo entero, señala con shift, copia y salta entre cambios", async () => {
    const v = prepare([A], WHOLE);
    await v.press(ENTER, DOWN);
    // Empieza en el primer cambio.
    await v.press("\x1b[A", SHIFT_DOWN, SHIFT_DOWN, "\x03");
    assert.deepEqual(v.copiedItems, ["uno\nUNO\n"]);
    // Esc quita primero lo señalado.
    await v.press(ESC);
    assert.match(v.see(), /e edit/);
    await v.press("]", "e");
    assert.deepEqual(v.edited, [["src/a.ts", 5]]);
    // Desde una línea eliminada, la siguiente que queda.
    await v.press("[", "e");
    assert.deepEqual(v.edited[1], ["src/a.ts", 2]);
    await v.press(ESC, ESC);
    assert.equal(v.closed(), true);
});

test("arrastrar señala, y un clic lleva el cursor", async () => {
    const v = prepare([A], WHOLE);
    await v.press("\x1b[A");
    const text = v.see().split("\n");
    const row = text.findIndex((line) => line.includes("- uno"));
    const col = text[row]!.indexOf("uno");
    await v.mouse("press", col + 1, row);
    await v.mouse("drag", col + 2, row + 1);
    await v.press("\x03");
    assert.deepEqual(v.copiedItems, ["no\nUN"]);
    await v.mouse("press", col, row);
    await v.press("\x03");
    // Sin nada señalado, ctrl+c vuelve a la lista.
    assert.match(v.see(), /tab edit/);
});

test("ctrl+e abre el archivo en el editor del usuario, y con «siempre» también las demás", async () => {
    const p = prepare([A, B]);
    assert.match(p.see(150), /tab edit +ctrl\+e my editor/);
    await p.press("\x05");
    assert.deepEqual(p.inItsOwn.map(([path]) => path), [A.path]);
    assert.deepEqual(p.edited, []);
    p.view.announce("no se pudo");
    assert.match(p.see(), /no se pudo/);

    p.status.always = true;
    await p.press("\t");
    assert.equal(p.inItsOwn.length, 2);
    assert.deepEqual(p.edited, []);
    assert.doesNotMatch(p.see(150), /my editor/);
});

test("lo borrado no se abre en ningún editor", async () => {
    const p = prepare([{ path: "c.ts", kind: "deleted", more: 0, less: 3 }]);
    await p.press("\x05");
    assert.deepEqual(p.inItsOwn, []);
});
