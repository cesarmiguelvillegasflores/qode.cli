import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CombinedAutocompleteProvider, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { commands } from "../../src/extensions/commands/index.ts";
import type { Menu } from "../../src/shared/menu.ts";

const CTRL_P = "\x10";
const CTRL_P_REPEATED = "\x1b[112;5:2u";
const CTRL_P_RELEASED = "\x1b[112;5:3u";

function open(mode = "tui") {
    let begin: Function = () => {};
    let key: ((data: string) => { consume?: boolean } | undefined) | undefined;
    let menu: Menu | undefined;
    let text = "";
    let position: unknown;
    const terminal = { rows: 40 };
    let drawn = "";
    const sentItems: string[] = [];
    const zones: { origin: string; zones: { id: string; row: number }[] }[] = [];
    const editor = {
        actionHandlers: new Map(),
        getText: () => text,
        setText: (added: string) => void (text = added),
        onSubmit: (sent: string) => void sentItems.push(sent),
    };
    const status = { focus: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    const provider = new CombinedAutocompleteProvider(
        [
            { name: "mia", description: "Mi comando ".repeat(20) },
            { name: "model", description: "Select model" },
            { name: "new", description: "Start a new session" },
        ],
        "/",
    );

    commands({
        on: (_e: string, f: Function) => (begin = f),
        getCommands: () => [{ name: "mia", source: "extension" }],
        events: { emit: (_e: string, data: (typeof zones)[number]) => void zones.push(data) },
    } as unknown as ExtensionAPI);
    begin({}, {
        mode,
        ui: {
            notify: (message: string) => assert.fail(message),
            addAutocompleteProvider: (f: Function) => assert.equal(f(provider), provider),
            onTerminalInput: (f: typeof key) => (key = f),
            custom: (
                create: Function,
                options?: { overlay?: boolean; overlayOptions?: unknown; onHandle?: Function },
            ) =>
                new Promise((resolveIt) => {
                    const terminate = (value: unknown) => {
                        menu = undefined;
                        resolveIt(value);
                    };
                    const tui = { terminal, getFocusedComponent: () => status.focus, requestRender: () => (drawn = text) };
                    options?.onHandle?.({ getBounds: () => ({ row: 5, col: 7, width: 66, height: 20 }) });
                    const created = create(tui, theme, undefined, terminate);
                    // El otro overlay solo consulta el foco y ya ha terminado.
                    if (options?.overlayOptions) {
                        menu = created;
                        position = options.overlayOptions;
                    }
                }),
        },
    });

    return {
        status,
        terminal,
        position: () => position,
        sentItems,
        zones,
        text: () => text,
        drawn: () => drawn,
        listener: () => key !== undefined,
        menu: () => menu,
        press: async (data: string) => {
            const result = key?.(data);
            await setTimeout(0);
            return result;
        },
        inMenu: async (data: string) => {
            menu?.handleInput(data);
            await setTimeout(0);
        },
    };
}

test("ctrl+p abre el menú; filtrar y enter ejecuta el comando", async () => {
    const t = open();
    assert.deepEqual(await t.press(CTRL_P), { consume: true });
    const { visible, ...position } = t.position() as Record<string, unknown>;
    assert.deepEqual(position, { anchor: "center", width: 66, offsetX: 0 });
    // Se esconde mientras haya una pregunta.
    assert.equal(typeof visible, "function");
    assert.match(t.menu()!.render(80).join("\n"), /Suggested[^]*Switch model[^]*New session[^]*Extensions[^]*\/mia/);
    for (const letter of "new") {
        await t.inMenu(letter);
    }
    assert.doesNotMatch(t.menu()!.render(80).join("\n"), /Switch model/);
    await t.inMenu("\r");
    assert.deepEqual(t.sentItems, ["/new"]);
    assert.equal(t.menu(), undefined);
});

test("las flechas mueven y tab deja el comando en el editor", async () => {
    const t = open();
    await t.press(CTRL_P);
    await t.inMenu("\x1b[B");
    await t.inMenu("\t");
    assert.equal(t.text(), "/new ");
    assert.equal(t.drawn(), "/new ");
    assert.deepEqual(t.sentItems, []);
});

test("escape y ctrl+p lo cierran sin ejecutar, y se puede reabrir", async () => {
    const t = open();
    for (const close of ["\x1b", CTRL_P]) {
        await t.press(CTRL_P);
        await t.inMenu(CTRL_P_REPEATED);
        assert.ok(t.menu());
        await t.inMenu(close);
        assert.equal(t.menu(), undefined);
    }
    assert.deepEqual(t.sentItems, []);
});

test("sin resultados, enter y tab no hacen nada", async () => {
    const t = open();
    await t.press(CTRL_P);
    await t.inMenu("z");
    await t.inMenu("\r");
    await t.inMenu("\t");
    assert.ok(t.menu());
});

test("deja pasar otras teclas, y ctrl+p fuera del editor o al soltarla", async () => {
    const t = open();
    assert.equal(await t.press("a"), undefined);
    assert.equal(await t.press(CTRL_P_RELEASED), undefined);
    t.status.focus = { render: () => [] };
    assert.equal(await t.press(CTRL_P), undefined);
    assert.equal(t.menu(), undefined);
});

test("cada línea mide el ancho del panel, que cabe en la terminal", async () => {
    const t = open();
    await t.press(CTRL_P);
    for (const rows of [7, 10, 24, 60]) {
        t.terminal.rows = rows;
        for (let width = 1; width <= 80; width++) {
            const lines = t.menu()!.render(width);
            assert.ok(lines.length <= rows, `${rows} filas`);
            for (const line of lines) {
                assert.equal(visibleWidth(line), width, `${width}: ${line}`);
            }
        }
    }
});

test("el panel no cambia de alto al filtrar", async () => {
    const t = open();
    await t.press(CTRL_P);
    const height = t.menu()!.render(64).length;
    await t.inMenu("z");
    assert.equal(t.menu()!.render(64).length, height);
    assert.match(t.menu()!.render(64).join("\n"), /No matching commands/);
});

test("un clic ejecuta el comando de su fila, y no los títulos", async () => {
    const t = open();
    await t.press(CTRL_P);
    const lines = t.menu()!.render(64);
    const click = (text: string) =>
        t.menu()!.handleMouse({
            type: "click",
            button: "left",
            y: lines.findIndex((l) => l.includes(text)),
        } as TuiMouseEvent);
    click("Suggested");
    assert.ok(t.menu());
    click("New session");
    await setTimeout(0);
    assert.deepEqual(t.sentItems, ["/new"]);
});

test("no hace nada fuera de la interfaz", () => {
    for (const mode of ["rpc", "json", "print"]) {
        assert.equal(open(mode).listener(), false);
    }
});

test("dice dónde están el panel y cada comando visible, y nada al cerrarse", async () => {
    const t = open();
    await t.press(CTRL_P);
    t.menu()!.render(66);
    // Pi sabe dónde quedó el panel después de dibujarlo.
    await setTimeout(0);
    const lastOnes = t.zones.at(-1)!;
    assert.equal(lastOnes.origin, "menu");
    assert.deepEqual(lastOnes.zones[0], { id: "menu", row: 5, col: 7, width: 66, height: 20 });
    // La fila 0 del panel es su borde: «Switch model» va bajo el título del grupo.
    const model = lastOnes.zones.find(({ id }) => id === "command:model")!;
    const drawing = t.menu()!.render(66);
    assert.match(drawing[model.row - 5]!, /Switch model/);
    await t.inMenu("\x1b");
    assert.deepEqual(t.zones.at(-1), { origin: "menu", zones: [] });
});
