import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CombinedAutocompleteProvider, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { comandos } from "../../src/extensiones/comandos/index.ts";
import type { Menu } from "../../src/comun/menu.ts";

const CTRL_P = "\x10";
const CTRL_P_REPETIDA = "\x1b[112;5:2u";
const CTRL_P_SOLTADA = "\x1b[112;5:3u";

function abrir(mode = "tui") {
    let iniciar: Function = () => {};
    let tecla: ((datos: string) => { consume?: boolean } | undefined) | undefined;
    let menu: Menu | undefined;
    let texto = "";
    let posicion: unknown;
    const terminal = { rows: 40 };
    let dibujado = "";
    const enviados: string[] = [];
    const zonas: { origen: string; zonas: { id: string; fila: number }[] }[] = [];
    const editor = {
        actionHandlers: new Map(),
        getText: () => texto,
        setText: (nuevo: string) => void (texto = nuevo),
        onSubmit: (enviado: string) => void enviados.push(enviado),
    };
    const estado = { foco: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    const proveedor = new CombinedAutocompleteProvider(
        [
            { name: "mia", description: "Mi comando ".repeat(20) },
            { name: "model", description: "Select model" },
            { name: "new", description: "Start a new session" },
        ],
        "/",
    );

    comandos({
        on: (_e: string, f: Function) => (iniciar = f),
        getCommands: () => [{ name: "mia", source: "extension" }],
        events: { emit: (_e: string, datos: (typeof zonas)[number]) => void zonas.push(datos) },
    } as unknown as ExtensionAPI);
    iniciar({}, {
        mode,
        ui: {
            notify: (mensaje: string) => assert.fail(mensaje),
            addAutocompleteProvider: (f: Function) => assert.equal(f(proveedor), proveedor),
            onTerminalInput: (f: typeof tecla) => (tecla = f),
            custom: (
                crear: Function,
                opciones?: { overlay?: boolean; overlayOptions?: unknown; onHandle?: Function },
            ) =>
                new Promise((resolver) => {
                    const terminar = (valor: unknown) => {
                        menu = undefined;
                        resolver(valor);
                    };
                    const tui = { terminal, getFocusedComponent: () => estado.foco, requestRender: () => (dibujado = texto) };
                    opciones?.onHandle?.({ getBounds: () => ({ row: 5, col: 7, width: 66, height: 20 }) });
                    const creado = crear(tui, theme, undefined, terminar);
                    // El otro overlay solo consulta el foco y ya ha terminado.
                    if (opciones?.overlayOptions) {
                        menu = creado;
                        posicion = opciones.overlayOptions;
                    }
                }),
        },
    });

    return {
        estado,
        terminal,
        posicion: () => posicion,
        enviados,
        zonas,
        texto: () => texto,
        dibujado: () => dibujado,
        escucha: () => tecla !== undefined,
        menu: () => menu,
        pulsar: async (datos: string) => {
            const resultado = tecla?.(datos);
            await setTimeout(0);
            return resultado;
        },
        enMenu: async (datos: string) => {
            menu?.handleInput(datos);
            await setTimeout(0);
        },
    };
}

test("ctrl+p abre el menú; filtrar y enter ejecuta el comando", async () => {
    const t = abrir();
    assert.deepEqual(await t.pulsar(CTRL_P), { consume: true });
    const { visible, ...posicion } = t.posicion() as Record<string, unknown>;
    assert.deepEqual(posicion, { anchor: "center", width: 66, offsetX: 0 });
    // Se esconde mientras haya una pregunta.
    assert.equal(typeof visible, "function");
    assert.match(t.menu()!.render(80).join("\n"), /Suggested[^]*Switch model[^]*New session[^]*Extensions[^]*\/mia/);
    for (const letra of "new") {
        await t.enMenu(letra);
    }
    assert.doesNotMatch(t.menu()!.render(80).join("\n"), /Switch model/);
    await t.enMenu("\r");
    assert.deepEqual(t.enviados, ["/new"]);
    assert.equal(t.menu(), undefined);
});

test("las flechas mueven y tab deja el comando en el editor", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    await t.enMenu("\x1b[B");
    await t.enMenu("\t");
    assert.equal(t.texto(), "/new ");
    assert.equal(t.dibujado(), "/new ");
    assert.deepEqual(t.enviados, []);
});

test("escape y ctrl+p lo cierran sin ejecutar, y se puede reabrir", async () => {
    const t = abrir();
    for (const cerrar of ["\x1b", CTRL_P]) {
        await t.pulsar(CTRL_P);
        await t.enMenu(CTRL_P_REPETIDA);
        assert.ok(t.menu());
        await t.enMenu(cerrar);
        assert.equal(t.menu(), undefined);
    }
    assert.deepEqual(t.enviados, []);
});

test("sin resultados, enter y tab no hacen nada", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    await t.enMenu("z");
    await t.enMenu("\r");
    await t.enMenu("\t");
    assert.ok(t.menu());
});

test("deja pasar otras teclas, y ctrl+p fuera del editor o al soltarla", async () => {
    const t = abrir();
    assert.equal(await t.pulsar("a"), undefined);
    assert.equal(await t.pulsar(CTRL_P_SOLTADA), undefined);
    t.estado.foco = { render: () => [] };
    assert.equal(await t.pulsar(CTRL_P), undefined);
    assert.equal(t.menu(), undefined);
});

test("cada línea mide el ancho del panel, que cabe en la terminal", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    for (const filas of [7, 10, 24, 60]) {
        t.terminal.rows = filas;
        for (let ancho = 1; ancho <= 80; ancho++) {
            const lineas = t.menu()!.render(ancho);
            assert.ok(lineas.length <= filas, `${filas} filas`);
            for (const linea of lineas) {
                assert.equal(visibleWidth(linea), ancho, `${ancho}: ${linea}`);
            }
        }
    }
});

test("el panel no cambia de alto al filtrar", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    const alto = t.menu()!.render(64).length;
    await t.enMenu("z");
    assert.equal(t.menu()!.render(64).length, alto);
    assert.match(t.menu()!.render(64).join("\n"), /No matching commands/);
});

test("un clic ejecuta el comando de su fila, y no los títulos", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    const lineas = t.menu()!.render(64);
    const clic = (texto: string) =>
        t.menu()!.handleMouse({
            type: "click",
            button: "left",
            y: lineas.findIndex((l) => l.includes(texto)),
        } as TuiMouseEvent);
    clic("Suggested");
    assert.ok(t.menu());
    clic("New session");
    await setTimeout(0);
    assert.deepEqual(t.enviados, ["/new"]);
});

test("no hace nada fuera de la interfaz", () => {
    for (const modo of ["rpc", "json", "print"]) {
        assert.equal(abrir(modo).escucha(), false);
    }
});

test("dice dónde están el panel y cada comando visible, y nada al cerrarse", async () => {
    const t = abrir();
    await t.pulsar(CTRL_P);
    t.menu()!.render(66);
    // Pi sabe dónde quedó el panel después de dibujarlo.
    await setTimeout(0);
    const ultimas = t.zonas.at(-1)!;
    assert.equal(ultimas.origen, "menu");
    assert.deepEqual(ultimas.zonas[0], { id: "menu", fila: 5, col: 7, ancho: 66, alto: 20 });
    // La fila 0 del panel es su borde: «Switch model» va bajo el título del grupo.
    const modelo = ultimas.zonas.find(({ id }) => id === "comando:model")!;
    const dibujo = t.menu()!.render(66);
    assert.match(dibujo[modelo.fila - 5]!, /Switch model/);
    await t.enMenu("\x1b");
    assert.deepEqual(t.zonas.at(-1), { origen: "menu", zonas: [] });
});
