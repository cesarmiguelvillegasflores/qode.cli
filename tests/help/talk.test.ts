import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import { Talk } from "../../src/extensions/help/talk.ts";
import type { Selection } from "../../src/extensions/help/talk.ts";
import { options } from "../../src/extensions/help/topics.ts";
import { texts } from "../../src/extensions/help/texts.ts";

const DOWN = "\x1b[B";
const UP = "\x1b[A";
const ENTER = "\r";
const ESC = "\x1b";

afterEach(() => setLanguage("en"));

const theme = {
    fg: (_c: string, t: string) => t,
    bg: (_c: string, t: string) => t,
    bold: (t: string) => t,
} as unknown as Theme;

function create({ model = true } = {}) {
    const chosenOnes: Selection[] = [];
    let closed = false;
    const talk = new Talk({
        options: options(),
        theme,
        hasModel: () => model,
        // Como «agente»: las demás lecciones no lo necesitan.
        needsModel: (topic) => topic === "agent",
        environment: {},
        onChoose: (e) => void chosenOnes.push(e),
        close: () => (closed = true),
    });
    const press = (...keys: string[]) => keys.forEach((t) => talk.handleInput(t));
    const balloon = () => plain(talk.balloonText());
    return { talk, chosenOnes, press, balloon, closed: () => closed };
}

const plain = (text: string) => text.replace(/\s+/g, " ");

// Dentro de los bordes del globo.
const WIDTH = 56;

test("cada línea mide el ancho y no pasa del alto que le dan", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (const mode of ["topics", "question"]) {
            const { talk, press } = create();
            if (mode === "question") {
                press(UP, ENTER);
            }
            for (const height of [3, 4, 5, 8, 13, 14, 20, 60]) {
                for (const width of [18, 38, WIDTH, 118]) {
                    const lines = talk.draw(width, height);
                    assert.ok(lines.length <= height, `${mode} ${width}x${height}: ${lines.length}`);
                    for (const line of lines) {
                        assert.equal(visibleWidth(line), width, `${mode} ${width}x${height}`);
                    }
                }
            }
        }
    }
});

test("la lista no salta al moverse ni al buscar, y la pregunta encoge el globo", () => {
    const { talk, press } = create();
    const height = talk.draw(WIDTH, 30).length;
    const row = () => talk.draw(WIDTH, 30).findIndex((l) => l.includes("Basics"));
    const first = row();
    const width = talk.width;
    press(DOWN);
    assert.equal(row(), first);
    press(..."mcp");
    assert.equal(talk.width, width);
    assert.equal(talk.draw(WIDTH, 30).length, height);
    press(UP, ENTER);
    assert.ok(talk.draw(WIDTH, 30).length < height);
});

test("con pocas filas, el aviso de que falta un modelo se sigue viendo", () => {
    const { talk, press } = create({ model: false });
    press(ENTER);
    assert.match(talk.draw(WIDTH, 7).join(" "), /For this I need the agent/);
});

test("solo enseña las opciones, con el mismo margen por todos los lados", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        const { talk, balloon, press } = create();
        press(DOWN);
        assert.equal(balloon(), "");
        const lines = talk.draw(talk.width, 35);
        // Se ven todas, y nada más que ellas, el campo y el pie.
        for (const { title } of options()) {
            assert.ok(lines.some((l) => l.includes(title)), title);
        }
        assert.ok(!lines.some((l) => /\d+\/\d+/.test(l)));
        assert.equal(lines[0]!.trim(), "");
        assert.ok(lines[1]!.includes(options()[0]!.group));
        assert.notEqual(lines.at(-2)!.trim(), "");
        assert.equal(lines.at(-1)!.trim(), "");
        // La línea más larga deja a la derecha lo mismo que a la izquierda.
        assert.equal(Math.min(...lines.map((l) => l.length - l.trimEnd().length)), 3);
    }
});

test("si no caben todas, dice por cuál va", () => {
    const { talk } = create();
    assert.ok(talk.draw(talk.width, 17).some((l) => l.includes(`1/${options().length}`)));
});

test("moverse con las flechas y elegir", () => {
    const t = create();
    t.press(DOWN, ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "model" }]);
});

test("en español, buscar y elegir un tema", () => {
    setLanguage("es");
    const t = create();
    t.press(..."mcp", ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "mcp" }]);
});

test("preguntar otra cosa abre el campo, esc vuelve y enter envía", () => {
    const t = create();
    t.press(UP, ENTER);
    assert.ok(t.balloon().includes(plain(texts().freeQuestion)));
    t.press(ESC);
    assert.equal(t.closed(), false);
    assert.equal(t.balloon(), "");
    t.press(ENTER);
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, []);
    t.press(..."hola");
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "question", text: "hola" }]);
});

test("lo buscado sin temas pasa a ser la pregunta", () => {
    const t = create();
    t.press(..."zzzz", ENTER, ENTER);
    assert.deepEqual(t.chosenOnes, [{ kind: "question", text: "zzzz" }]);
});

test("sin modelo, null avisa y no envía", () => {
    const t = create({ model: false });
    t.press(ENTER);
    assert.deepEqual(t.chosenOnes, []);
    assert.ok(t.balloon().includes(plain(texts().noModel)));
    t.press(UP, ENTER, ..."hola", ENTER);
    assert.deepEqual(t.chosenOnes, []);
    assert.ok(t.balloon().includes(plain(texts().noModel)));
});

test("el 0x08 borra lo buscado y, con la búsqueda vacía, cierra", () => {
    const t = create();
    t.press("m", "\x08");
    assert.equal(t.closed(), false);
    t.press("\x08");
    assert.equal(t.closed(), true);
});

test("un clic en un tema lo elige", () => {
    const t = create();
    const lines = t.talk.draw(WIDTH, 40);
    const y = lines.findIndex((l) => l.includes("What is a provider?"));
    t.talk.handleMouse({ type: "click", button: "left", x: 10, y } as never);
    assert.deepEqual(t.chosenOnes, [{ kind: "topic", id: "provider" }]);
});
