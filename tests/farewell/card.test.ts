import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import { PET_WIDTH, PET } from "../../src/shared/pet.ts";
import { drawFarewell } from "../../src/extensions/farewell/card.ts";
import type { Summary } from "../../src/extensions/farewell/card.ts";

const SUMMARY: Summary = {
    title: "Fix the login",
    duration: 42 * 60_000,
    messages: 8,
    tools: 1,
    model: "claude-opus-5-6",
    consumption: { cost: 0.412, entry: 182_000, output: 9_300 },
    folder: "~/Projects/qode_cli",
    branch: "main",
    command: "qode --session 0199aaaa-bbbb-7ccc-8ddd-eeeeffff0001",
};
const noColor = (_color: string, text: string) => text;
const draw = (summary: Summary | undefined, width: number) => drawFarewell(summary, width, noColor);

afterEach(() => setLanguage("en"));

test("the whole null on the left and the data on its right", () => {
    setLanguage("es");
    const lines = draw(SUMMARY, 80);
    assert.deepEqual(lines.slice(1, 8).map((l) => l.slice(0, PET_WIDTH)), PET);
    assert.deepEqual(lines.slice(1, 8).map((l) => l.slice(PET_WIDTH + 4)), [
        "¡Gracias por usar qode.cli! Hasta pronto.",
        "",
        "SESIÓN     Fix the login",
        "DURACIÓN   42m",
        "ACTIVIDAD  8 mensajes · 1 herramienta",
        "MODELO     claude-opus-5-6 · $0.412 · ↑182k ↓9.3k",
        "CARPETA    ~/Projects/qode_cli · main",
    ]);
    assert.deepEqual(lines.slice(8), ["", "Para retomar esta sesión:", SUMMARY.command, ""]);
});

test("comes out in qode's language", () => {
    const text = draw(SUMMARY, 80).join("\n");
    assert.match(text, /Thanks for using qode\.cli!/);
    assert.match(text, /8 messages · 1 tool call\n/);
});

test("without messages, only null and the farewell", () => {
    const lines = draw(undefined, 80);
    assert.equal(lines.length, PET.length + 2);
    assert.deepEqual(lines.slice(1, -1).map((l) => l.slice(0, PET_WIDTH)), PET);
    assert.equal(lines.filter((l) => visibleWidth(l) > PET_WIDTH).length, 1);
});

test("leaves out what is not known", () => {
    const text = draw(
        { ...SUMMARY, title: undefined, model: undefined, branch: undefined, command: undefined },
        80,
    ).join("\n");
    assert.doesNotMatch(text, /SESSION|MODEL|resume|main/);
    assert.match(text, /FOLDER +~\/Projects\/qode_cli/);
});

test("nothing exceeds the terminal except the command, which is not trimmed", () => {
    const long = {
        ...SUMMARY,
        title: "日本語 ".repeat(40),
        folder: `~/${"carpeta/".repeat(20)}final`,
        model: "model-".repeat(20),
    };
    for (let width = 20; width <= 140; width++) {
        for (const line of draw(long, width)) {
            const fixedOne = line === SUMMARY.command || line === "To resume this session:";
            assert.ok(fixedOne || visibleWidth(line) <= width, `${width}: ${line}`);
        }
        assert.ok(draw(long, width).includes(SUMMARY.command!));
    }
});

test("on a narrow terminal the data goes below null", () => {
    const lines = draw(SUMMARY, 45);
    assert.deepEqual(lines.slice(1, 8), PET);
    assert.match(lines[9]!, /^Thanks/);
});

test("of the folder the end and the branch are kept", () => {
    const lines = draw({ ...SUMMARY, folder: `~/${"x".repeat(80)}/final` }, 80);
    assert.match(lines.join("\n"), /FOLDER +…x+\/final · main/);
});

test("escapes the data's control sequences", () => {
    const text = draw({ ...SUMMARY, title: "a\x1b[31mb", branch: "r\x07" }, 80).join("\n");
    assert.doesNotMatch(text, /[\x1b\x07]/);
});
