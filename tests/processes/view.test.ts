import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import type { TuiMouseEvent } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/shared/language.ts";
import type { Proceso } from "../../src/shared/processes.ts";
import { Vista } from "../../src/extensions/processes/view.ts";

afterEach(() => ponerIdioma("en"));

const theme = { fg: (_c: string, x: string) => x, bg: (_c: string, x: string) => x, bold: (x: string) => x } as any;
const [ENTER, ESC, ABAJO] = ["\r", "\x1b", "\x1b[B"];

const crear = (n: number): Proceso[] =>
    Array.from({ length: n }, (_, i) => ({
        pid: 10 + i, inicio: i, comando: `npm run dev${i}`, desde: Date.now() - 119_000, pausado: false,
    }));

function preparar(procesos: Proceso[], { filas = 30, inicial = undefined as number | undefined, fallo = undefined as string | undefined } = {}) {
    const hecho: [string, number][] = [];
    let cerrada = false;
    const vista = new Vista({
        procesos,
        inicial,
        hacer: async (orden, { pid }) => (hecho.push([orden, pid]), fallo),
        theme,
        filasTerminal: () => filas,
        borde: (x) => x,
        redibujar: () => {},
        cerrar: () => (cerrada = true),
    });
    const ver = (ancho = 78) => {
        const lineas = vista.render(ancho);
        assert.ok(lineas.length <= filas);
        for (const linea of lineas) {
            assert.equal(visibleWidth(linea), ancho, JSON.stringify(linea));
        }
        return lineas.map(stripTerminalSequences);
    };
    return {
        vista, hecho, ver,
        texto: () => ver().join("\n"),
        cerrada: () => cerrada,
        pulsar: (...teclas: string[]) => teclas.forEach((tecla) => vista.handleInput(tecla)),
        clic: (buscado: string) => {
            const lineas = ver();
            const y = lineas.findIndex((linea) => linea.includes(buscado));
            const x = visibleWidth(lineas[y]!.slice(0, lineas[y]!.indexOf(buscado)));
            vista.handleMouse({ type: "click", button: "left", x, y, width: 78, height: lineas.length } as TuiMouseEvent);
        },
    };
}

test("enter pausa el elegido y, en pausa, lo reanuda", () => {
    const lista = crear(2);
    const p = preparar(lista);
    assert.match(p.texto(), /● npm run dev0 +running · 2m/);
    p.pulsar(ABAJO, ENTER);
    p.vista.actualizar([lista[0]!, { ...lista[1]!, pausado: true }]);
    assert.match(p.texto(), /○ npm run dev1 +paused[^]*PID 11[^]*enter resume/);
    p.pulsar(ENTER);
    assert.deepEqual(p.hecho, [["pausar", 11], ["reanudar", 11]]);
});

test("terminar pide confirmarlo, y cualquier otra tecla lo deja", () => {
    const p = preparar(crear(2));
    p.pulsar("x");
    assert.match(p.texto(), /x end it for good/);
    for (const otra of [ENTER, ESC, "n", ABAJO]) {
        p.pulsar(otra, "x");
        assert.deepEqual(p.hecho, [], JSON.stringify(otra));
    }
    assert.equal(p.cerrada(), false);
    p.pulsar("x");
    assert.deepEqual(p.hecho, [["terminar", 11]]);
    // Mientras acaba no se le puede pedir nada más.
    assert.match(p.texto(), /npm run dev1 +ending…/);
    p.pulsar(ENTER, "x", "x");
    assert.equal(p.hecho.length, 1);
});

test("con el ratón se elige, se pausa y se termina", () => {
    const p = preparar(crear(3));
    p.clic("npm run dev2");
    p.clic("enter pause");
    p.clic("x end");
    p.clic("esc no");
    p.clic("x end");
    p.clic("x end it");
    assert.deepEqual(p.hecho, [["pausar", 12], ["terminar", 12]]);
});

test("cuando uno acaba se elige el que queda en su sitio, y sin ninguno lo dice", () => {
    const [a, b, c] = crear(3);
    const p = preparar([a!, b!, c!], { inicial: 11 });
    p.pulsar("x");
    p.vista.actualizar([a!, c!]);
    // Lo que se iba a confirmar era del otro.
    p.pulsar("x");
    assert.deepEqual(p.hecho, []);
    assert.match(p.texto(), /PID 12/);
    p.vista.actualizar([]);
    assert.match(p.texto(), /None left/);
    p.pulsar(ENTER, "x", ESC);
    assert.equal(p.cerrada(), true);
});

test("dice por qué no se pudo", async () => {
    const p = preparar(crear(1), { fallo: "no se puede" });
    p.pulsar(ENTER);
    await new Promise((seguir) => setImmediate(seguir));
    assert.match(p.texto(), /no se puede/);
});

test("cabe en cualquier terminal, con comandos largos o raros", () => {
    const lista = crear(40).map((uno) => ({ ...uno, comando: `${uno.comando} \x1b[2J\n${"日x".repeat(60)}` }));
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        const p = preparar(lista, { filas: 16, inicial: 45 });
        for (const ancho of [78, 40, 14]) {
            assert.ok(p.ver(ancho).some((linea) => linea.includes("▌")));
        }
    }
});
