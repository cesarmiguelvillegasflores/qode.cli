import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { setLanguage } from "../../src/shared/language.ts";
import { firstMessageOf, sessionTitle } from "../../src/shared/session.ts";
import { sessions } from "../../src/extensions/sessions/index.ts";
import { age, summarize } from "../../src/extensions/sessions/sessions.ts";
import type { Session } from "../../src/extensions/sessions/sessions.ts";
import { View } from "../../src/extensions/sessions/view.ts";
import type { Selection } from "../../src/extensions/sessions/view.ts";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";

afterEach(() => setLanguage("en"));

const ENTER = "\r";
const ESC = "\x1b";
const TAB = "\t";
const DOWN = "\x1b[B";
const ALT_R = "\x1br";
const ERASE_ALL = "\x15";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    bold: (text: string) => text,
} as any;

const info = (id: string, firstMessage: string, messageCount = 2, name?: string) =>
    ({ id, firstMessage, messageCount, name, modified: new Date(0), path: `/${id}` }) as any;
const CURRENT = { id: "yo", path: "/yo", firstMessageText: "la mía" };

function prepare(sessions: Session[], saves = true) {
    const chosenOnes: Selection[] = [];
    const names: [string, string][] = [];
    let closed = false;
    const view = new View({
        sessions,
        now: 0,
        onChoose: (selectionMade) => chosenOnes.push(selectionMade),
        rename: ({ id }, name) => {
            names.push([id, name]);
            return saves;
        },
        theme,
        terminalRows: () => 30,
        border: (text) => text,
        close: () => (closed = true),
    });
    view.focused = true;
    return {
        chosenOnes,
        names,
        closed: () => closed,
        press: (...keys: string[]) => keys.forEach((key) => view.handleInput(key)),
        see: (width = 78) => {
            const lines = view.render(width);
            for (const line of lines) {
                assert.equal(visibleWidth(line), width, JSON.stringify(line));
            }
            return lines.map(stripTerminalSequences).join("\n");
        },
    };
}

test("dice hace cuánto fue", () => {
    const does = (minutes: number) => age(0, minutes * 60_000);
    assert.deepEqual(
        [0, 5, 59, 60, 1439, 1440, 13 * 1440, 14 * 1440].map(does),
        ["now", "5m", "59m", "1h", "23h", "1d", "13d", "2w"],
    );
    // Un reloj que se atrasó no da tiempos negativos.
    assert.equal(does(-5), "now");
});

test("el título es el nombre o, si no, el primer mensaje con texto", () => {
    assert.equal(sessionTitle("Con nombre", "hola"), "Con nombre");
    assert.equal(sessionTitle(undefined, "\n hola\n\nmundo"), "hola mundo");
    assert.equal(sessionTitle(undefined, "x".repeat(9999)).length, 200);
    const message = (role: string, content: unknown) => ({ type: "message", message: { role, content } }) as any;
    const image = [{ type: "image" }];
    const text = [{ type: "text", text: "mira" }];
    assert.equal(
        firstMessageOf([message("assistant", text), message("user", image), message("user", text), message("user", "z")]),
        "mira",
    );
    assert.equal(firstMessageOf([]), undefined);
});

test("la actual va primero, aunque no esté guardada, y las vacías no salen", () => {
    const savedOnes = [info("a", "hola"), info("b", "x", 2, "Con nombre"), info("c", "", 0)];
    assert.deepEqual(
        summarize(savedOnes, CURRENT, 7).map(({ id, current, modified }) => [id, current, modified]),
        [["yo", true, 7], ["a", false, 0], ["b", false, 0]],
    );
    const withItsOwn = summarize([...savedOnes, info("yo", "la mía")], CURRENT, 7);
    assert.deepEqual(withItsOwn.map(({ id }) => id), ["yo", "a", "b"]);
    assert.equal(withItsOwn[0]!.modified, 0);
});

test("lista las sesiones y abre la elegida, una nueva o todas", () => {
    const v = prepare(summarize([info("a", "hola"), info("b", "\x1b[2Jx")], CURRENT, 0));
    assert.match(v.see(), /Current[^]*la mía +now[^]*Earlier in this project[^]*hola[^]*More[^]*New session[^]*See all +\/resume/);
    assert.ok(!v.see().includes("\x1b[2J"));
    v.press(DOWN, ENTER, DOWN, DOWN, ENTER, DOWN, ENTER);
    assert.deepEqual(
        v.chosenOnes.map((oneOf) => (oneOf.kind === "session" ? oneOf.session.id : oneOf.kind)),
        ["a", "new", "all"],
    );
    v.press(ALT_R);
    assert.equal(v.closed(), true);
});

test("Tab cambia el nombre de la elegida y vuelve a ella", () => {
    const v = prepare(summarize([info("a", "hola"), info("b", "adiós", 2, "Vieja")], CURRENT, 0));
    v.press(DOWN, TAB);
    assert.match(v.see(), /Rename session/);
    v.press(..."Mi título", ENTER);
    assert.deepEqual(v.names, [["a", "Mi título"]]);
    assert.match(v.see(), /Mi título[^]*2\/5/);
    // Otra vez: empieza con el nombre nuevo, y sin cambios no guarda nada.
    v.press(TAB, ENTER);
    assert.equal(v.names.length, 1);
    // Vacío lo quita, y Esc no guarda.
    v.press(DOWN, TAB, "z", ESC);
    assert.match(v.see(), /Vieja/);
    v.press(TAB, ERASE_ALL, ENTER);
    assert.deepEqual(v.names.at(-1), ["b", ""]);
    assert.match(v.see(), /adiós/);
    assert.equal(v.closed(), false);
});

test("renombrar conserva lo buscado, y lo que no es una sesión no se renombra", () => {
    const v = prepare(summarize([info("a", "hola"), info("b", "adiós")], CURRENT, 0));
    v.press(..."adi", TAB, ..."adivina", ENTER);
    assert.deepEqual(v.names, [["b", "adivina"]]);
    assert.match(v.see(), /adivina[^]*1\/1/);
    const another = prepare(summarize([], CURRENT, 0));
    another.press(DOWN, TAB);
    assert.match(another.see(), /New session/);
});

test("si no se pudo guardar, el nombre escrito sigue ahí", () => {
    const v = prepare(summarize([], CURRENT, 0), false);
    v.press(TAB, ..."Nombre", ENTER);
    assert.match(v.see(), /Rename session[^]*Nombre/);
});

test("nada se sale, en los dos idiomas y a cualquier ancho", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        const v = prepare(summarize([info("a", "日x".repeat(60))], { ...CURRENT, firstMessageText: "日".repeat(99) }, 0));
        [20, 40, 78].forEach(v.see);
        v.press(TAB);
        [20, 40, 78].forEach(v.see);
    }
});

test("antes de cambiar de sesión pregunta solo si el agente trabaja, y al negarse sigue", async () => {
    let before: any;
    sessions({
        on: (event: string, f: unknown) => event === "session_before_switch" && (before = f),
        events: { on() {} },
        registerCommand() {},
    } as any);
    const change = async (isFree: boolean, reply: boolean, mode = "tui") => {
        let questions = 0;
        let working = 0;
        const result = await before({ reason: "new" }, {
            mode,
            isIdle: () => isFree,
            ui: { select: async (_t: string, [yes, no]: string[]) => (questions++, reply ? yes : no), setWorkingVisible: () => working++ },
        });
        return [result?.cancel === true, questions, working];
    };
    assert.deepEqual(await change(true, false), [false, 0, 0]);
    assert.deepEqual(await change(false, true), [false, 1, 0]);
    assert.deepEqual(await change(false, false), [true, 1, 1]);
    assert.deepEqual(await change(false, false, "print"), [false, 0, 0]);
});
