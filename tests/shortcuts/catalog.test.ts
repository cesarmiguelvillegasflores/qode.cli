import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { KeybindingsManager } from "@earendil-works/pi-tui";
import { nombreDeTecla } from "../../src/shared/shortcuts.ts";
import { IDIOMAS, ponerIdioma } from "../../src/shared/language.ts";
import { ANCHO_MENU, Menu } from "../../src/shared/menu.ts";
import { filtrarAtajos, leerAtajos } from "../../src/extensions/shortcuts/catalog.ts";

afterEach(() => ponerIdioma("en"));

// Las teclas de Pi, que solo exporta su tipo.
const { KeybindingsManager: TeclasDePi } = await import(
    new URL("core/keybindings.js", import.meta.resolve("@earendil-works/pi-coding-agent")).href
);
const dePi: KeybindingsManager = new TeclasDePi();
const teclasDe = (accion: string) => {
    // Una acción que Pi ya no tenga desaparecería del panel sin avisar.
    assert.ok(dePi.getDefinition(accion as never), accion);
    return dePi.getKeys(accion as never);
};
const titulos = (lista: { titulo: string }[]) => lista.map(({ titulo }) => titulo);

test("los atajos salen en el idioma actual", () => {
    assert.equal(leerAtajos(teclasDe, true)[0]!.titulo, "Command menu");
    ponerIdioma("es");
    const [primero] = leerAtajos(teclasDe, true);
    assert.deepEqual(primero, { grupo: "General", titulo: "Menú de comandos", teclas: ["ctrl+p"] });
    assert.equal(nombreDeTecla("ctrl+pageUp"), "ctrl+repág");
    ponerIdioma("en");
    assert.equal(nombreDeTecla("ctrl+pageUp"), "ctrl+pgup");
    assert.equal(nombreDeTecla("alt+left"), "alt+←");
});

test("usa las teclas del usuario y omite las acciones sin tecla", () => {
    const teclas: Record<string, string[]> = { "app.session.new": ["alt+n"] };
    const lista = leerAtajos((accion) => teclas[accion] ?? [], true);
    assert.deepEqual(titulos(lista), [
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
    const con = (teclas: string[]) =>
        leerAtajos((accion) => (accion === "app.thinking.cycle" ? teclas : []), true)
            .filter(({ grupo }) => grupo === "Model")
            .map(({ titulo, teclas }) => [titulo, ...teclas]);
    const propias = [["Think more", "shift+up"], ["Think less", "shift+down"]];
    assert.deepEqual(con(["shift+up", "shift+down"]), propias);
    assert.deepEqual(con(["alt+t", "shift+up", "shift+down"]), [...propias, ["Next thinking level", "alt+t"]]);
});

test("los de desplazarse solo salen a pantalla completa", () => {
    assert.ok(titulos(leerAtajos(teclasDe, true)).includes("Scroll up one page"));
    assert.ok(!titulos(leerAtajos(teclasDe, false)).includes("Scroll up one page"));
});

test("busca por lo que hace y por la tecla", () => {
    ponerIdioma("es");
    const lista = leerAtajos(teclasDe, true);
    assert.equal(filtrarAtajos(lista, " "), lista);
    assert.equal(filtrarAtajos(lista, "deshacer")[0]!.titulo, "Deshacer");
    assert.equal(filtrarAtajos(lista, "ctrl+l")[0]!.titulo, "Cambiar modelo");
    assert.ok(titulos(filtrarAtajos(lista, "repág")).includes("Subir una página"));
});

test("en cada idioma caben el título y al menos una tecla de cada atajo", () => {
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    for (const idioma of IDIOMAS) {
        ponerIdioma(idioma);
        const elementos = leerAtajos(teclasDe, true);
        const lineas = new Menu({
            elementos,
            filtrar: filtrarAtajos,
            teclasDe: ({ teclas }) => teclas,
            textos: { buscar: "", sinResultados: "", ayuda: "" },
            atajos: ["f1"],
            theme: theme as unknown as Theme,
            filasTerminal: () => 200,
            borde: (texto) => texto,
            alElegir() {},
            cerrar() {},
        }).render(ANCHO_MENU);
        for (const { titulo, teclas } of elementos) {
            assert.ok(
                lineas.some((l) => l.includes(`${titulo}  `) && l.includes(nombreDeTecla(teclas[0]!))),
                `${idioma}: ${titulo}`,
            );
        }
        assert.ok(lineas.every((l) => visibleWidth(l) === ANCHO_MENU));
    }
});
