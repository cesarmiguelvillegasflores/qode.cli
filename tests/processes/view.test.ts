import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import type { ProcessInfo } from "../../src/shared/processes.ts";
import { View } from "../../src/extensions/processes/view.ts";

afterEach(() => setLanguage("en"));

const theme = { fg: (_c: string, x: string) => x, bg: (_c: string, x: string) => x, bold: (x: string) => x } as any;
const [ENTER, ESC, DOWN] = ["\r", "\x1b", "\x1b[B"];

const create = (n: number): ProcessInfo[] =>
    Array.from({ length: n }, (_, i) => ({
        pid: 10 + i, start: i, command: `npm run dev${i}`, from: Date.now() - 119_000, isPaused: false,
    }));

function prepare(processes: ProcessInfo[], { rows = 30, initial = undefined as number | undefined, failure = undefined as string | undefined } = {}) {
    const done: [string, number][] = [];
    let closed = false;
    const view = new View({
        processes,
        initial,
        make: async (shellCommand, { pid }) => (done.push([shellCommand, pid]), failure),
        theme,
        terminalRows: () => rows,
        border: (x) => x,
        redraw: () => {},
        close: () => (closed = true),
    });
    const see = (width = 78) => {
        const lines = view.render(width);
        assert.ok(lines.length <= rows);
        for (const line of lines) {
            assert.equal(visibleWidth(line), width, JSON.stringify(line));
        }
        return lines.map(stripTerminalSequences);
    };
    return {
        view, done, see,
        text: () => see().join("\n"),
        closed: () => closed,
        press: (...keys: string[]) => keys.forEach((key) => view.handleInput(key)),
        click: (query: string) => {
            const lines = see();
            const y = lines.findIndex((line) => line.includes(query));
            const x = visibleWidth(lines[y]!.slice(0, lines[y]!.indexOf(query)));
            view.handleMouse({ type: "click", button: "left", x, y, width: 78, height: lines.length } as TuiMouseEvent);
        },
    };
}

test("enter pausa el elegido y, en pausa, lo reanuda", () => {
    const list = create(2);
    const p = prepare(list);
    assert.match(p.text(), /● npm run dev0 +running · 2m/);
    p.press(DOWN, ENTER);
    p.view.update([list[0]!, { ...list[1]!, isPaused: true }]);
    assert.match(p.text(), /○ npm run dev1 +paused[^]*PID 11[^]*enter resume/);
    p.press(ENTER);
    assert.deepEqual(p.done, [["pause", 11], ["resume", 11]]);
});

test("terminar pide confirmarlo, y cualquier otra tecla lo deja", () => {
    const p = prepare(create(2));
    p.press("x");
    assert.match(p.text(), /x end it for good/);
    for (const another of [ENTER, ESC, "n", DOWN]) {
        p.press(another, "x");
        assert.deepEqual(p.done, [], JSON.stringify(another));
    }
    assert.equal(p.closed(), false);
    p.press("x");
    assert.deepEqual(p.done, [["terminate", 11]]);
    // Mientras acaba no se le puede pedir nada más.
    assert.match(p.text(), /npm run dev1 +ending…/);
    p.press(ENTER, "x", "x");
    assert.equal(p.done.length, 1);
});

test("con el ratón se elige, se pausa y se termina", () => {
    const p = prepare(create(3));
    p.click("npm run dev2");
    p.click("enter pause");
    p.click("x end");
    p.click("esc no");
    p.click("x end");
    p.click("x end it");
    assert.deepEqual(p.done, [["pause", 12], ["terminate", 12]]);
});

test("cuando uno acaba se elige el que queda en su sitio, y sin ninguno lo dice", () => {
    const [a, b, c] = create(3);
    const p = prepare([a!, b!, c!], { initial: 11 });
    p.press("x");
    p.view.update([a!, c!]);
    // Lo que se iba a confirmar era del otro.
    p.press("x");
    assert.deepEqual(p.done, []);
    assert.match(p.text(), /PID 12/);
    p.view.update([]);
    assert.match(p.text(), /None left/);
    p.press(ENTER, "x", ESC);
    assert.equal(p.closed(), true);
});

test("dice por qué no se pudo", async () => {
    const p = prepare(create(1), { failure: "no se puede" });
    p.press(ENTER);
    await new Promise((follow) => setImmediate(follow));
    assert.match(p.text(), /no se puede/);
});

test("cabe en cualquier terminal, con comandos largos o raros", () => {
    const list = create(40).map((oneItem) => ({ ...oneItem, command: `${oneItem.command} \x1b[2J\n${"日x".repeat(60)}` }));
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        const p = prepare(list, { rows: 16, initial: 45 });
        for (const width of [78, 40, 14]) {
            assert.ok(p.see(width).some((line) => line.includes("▌")));
        }
    }
});
