import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { KeybindingsManager } from "@earendil-works/pi-tui";
import { keyName } from "../../src/shared/shortcuts.ts";
import { LANGUAGES, setLanguage } from "../../src/shared/language.ts";
import { MENU_WIDTH, Menu } from "../../src/shared/menu.ts";
import { filterShortcuts, readShortcuts } from "../../src/extensions/shortcuts/catalog.ts";

afterEach(() => setLanguage("en"));

// Las teclas de Pi, que solo exporta su tipo.
const { KeybindingsManager: PiKeys } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);
const fromPi: KeybindingsManager = new PiKeys();
const keysOf = (action: string) => {
    // Una acción que Pi ya no tenga desaparecería del panel sin avisar.
    assert.ok(fromPi.getDefinition(action as never), action);
    return fromPi.getKeys(action as never);
};
const titles = (list: { title: string }[]) => list.map(({ title }) => title);

test("los atajos salen en el idioma actual", () => {
    assert.equal(readShortcuts(keysOf, true)[0]!.title, "Command menu");
    setLanguage("es");
    const [firstOne] = readShortcuts(keysOf, true);
    assert.deepEqual(firstOne, { group: "General", title: "Menú de comandos", keys: ["ctrl+p"] });
    assert.equal(keyName("ctrl+pageUp"), "ctrl+repág");
    setLanguage("en");
    assert.equal(keyName("ctrl+pageUp"), "ctrl+pgup");
    assert.equal(keyName("alt+left"), "alt+←");
});

test("usa las teclas del usuario y omite las acciones sin tecla", () => {
    const keys: Record<string, string[]> = { "app.session.new": ["alt+n"] };
    const list = readShortcuts((action) => keys[action] ?? [], true);
    assert.deepEqual(titles(list), [
        "Command menu",
        "Keyboard shortcuts",
        "Learn with null", "Switch mode: plan, manual or auto",
        "Review and edit uncommitted changes",
        "Choose a change in the Changes panel",
        "Manage the background processes",
        "Open lazygit: commits, branches and history",
        "Open or rename a session",
        "New session",
        "Think more",
        "Think less",
        "Run a command, at the start",
        "Run in the terminal, at the start",
        "Same, without telling the model",
    ]);
});

test("shift+↑ y shift+↓ tienen sus filas; las demás teclas del nivel, si el usuario puso alguna", () => {
    const withValue = (keys: string[]) =>
        readShortcuts((action) => (action === "app.thinking.cycle" ? keys : []), true)
            .filter(({ group }) => group === "Model")
            .map(({ title, keys }) => [title, ...keys]);
    const ownOnes = [["Think more", "shift+up"], ["Think less", "shift+down"]];
    assert.deepEqual(withValue(["shift+up", "shift+down"]), ownOnes);
    assert.deepEqual(withValue(["alt+t", "shift+up", "shift+down"]), [...ownOnes, ["Next thinking level", "alt+t"]]);
});

test("los de desplazarse solo salen a pantalla completa", () => {
    assert.ok(titles(readShortcuts(keysOf, true)).includes("Scroll up one page"));
    assert.ok(!titles(readShortcuts(keysOf, false)).includes("Scroll up one page"));
});

test("busca por lo que hace y por la tecla", () => {
    setLanguage("es");
    const list = readShortcuts(keysOf, true);
    assert.equal(filterShortcuts(list, " "), list);
    assert.equal(filterShortcuts(list, "deshacer")[0]!.title, "Deshacer");
    assert.equal(filterShortcuts(list, "ctrl+l")[0]!.title, "Cambiar modelo");
    assert.ok(titles(filterShortcuts(list, "repág")).includes("Subir una página"));
});

test("en cada idioma caben el título y al menos una tecla de cada atajo", () => {
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    for (const language of LANGUAGES) {
        setLanguage(language);
        const items = readShortcuts(keysOf, true);
        const lines = new Menu({
            items,
            filter: filterShortcuts,
            keysOf: ({ keys }) => keys,
            texts: { find: "", noResults: "", help: "" },
            shortcuts: ["f1"],
            theme: theme as unknown as Theme,
            terminalRows: () => 200,
            border: (text) => text,
            onChoose() {},
            close() {},
        }).render(MENU_WIDTH);
        for (const { title, keys } of items) {
            assert.ok(
                lines.some((l) => l.includes(`${title}  `) && l.includes(keyName(keys[0]!))),
                `${language}: ${title}`,
            );
        }
        assert.ok(lines.every((l) => visibleWidth(l) === MENU_WIDTH));
    }
});
