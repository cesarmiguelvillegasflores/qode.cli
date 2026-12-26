import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { rolesOf, paintWith } from "../../src/shared/roles.ts";
import { THEMES } from "../../src/extensions/themes/catalog.ts";

const OWN = ["qode-theme-dark", "qode-theme-light"];
const withBorder = (border: string) => ({
    actionHandlers: new Map(),
    onSubmit() {},
    borderColor: (text: string) => `${border}:${text}`,
});
function tuiWith(child: object) {
    const container = new Container();
    container.children.push(child as never);
    return { children: [container] } as unknown as TUI;
}
const theme = (name: string) =>
    ({ name, fg: (color: string, text: string) => `${color}:${text}` }) as unknown as Theme;

test("los temas propios de qode existen y separan el logo, las etiquetas y los datos", () => {
    for (const name of OWN) {
        assert.ok(THEMES.some((t) => t.name === name), name);
        const { logo, label, datum, value } = rolesOf(name);
        assert.deepEqual([logo, label, datum, value], ["border", "muted", "syntaxNumber", "text"]);
    }
});

test("los demás temas comparten el reparto común", () => {
    const commons = { logo: "accent", label: "accent", datum: "muted", value: "muted", cost: "text" };
    const others = THEMES.map(({ name }) => name).filter((name) => !OWN.includes(name));
    for (const name of [...others, "system", "mio", undefined]) {
        assert.deepEqual(rolesOf(name), commons, name);
    }
});

test("pinta con el papel del tema o con el token tal cual", () => {
    const tui = tuiWith(withBorder("medio"));
    assert.equal(paintWith(tui, theme("nord"), "logo", "x"), "accent:x");
    assert.equal(paintWith(tui, theme("qode-theme-dark"), "label", "x"), "muted:x");
    assert.equal(paintWith(tui, theme("qode-theme-dark"), "accent", "x"), "accent:x");
});

test("con los temas de qode, el logo sigue al borde del chat aunque cambie", () => {
    const editor = withBorder("medio");
    const tui = tuiWith(editor);
    assert.equal(paintWith(tui, theme("qode-theme-light"), "logo", "x"), "medio:x");
    editor.borderColor = (text) => `alto:${text}`;
    assert.equal(paintWith(tui, theme("qode-theme-light"), "logo", "x"), "alto:x");
    // Sin editor, el borde del tema.
    assert.equal(paintWith(tuiWith({}), theme("qode-theme-light"), "logo", "x"), "border:x");
});
