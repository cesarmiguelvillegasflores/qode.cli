import assert from "node:assert/strict";
import { test } from "node:test";
import { mover, vigente } from "../../src/extensiones/lateral/lista.ts";
import { antiguedad, listaDeSesiones, resumir } from "../../src/extensiones/lateral/sesiones.ts";

const theme = { fg: (_c: string, texto: string) => texto } as any;
const info = (id: string, firstMessage: string, messageCount = 2, name?: string) =>
    ({ id, firstMessage, messageCount, name, modified: new Date(0), path: `/${id}` }) as any;

test("dice hace cuánto fue", () => {
    const hace = (minutos: number) => antiguedad(0, minutos * 60_000);
    assert.deepEqual(
        [0, 5, 59, 60, 1439, 1440, 13 * 1440, 14 * 1440].map(hace),
        ["now", "5m", "59m", "1h", "23h", "1d", "13d", "2w"],
    );
    // Un reloj que se atrasó no da tiempos negativos.
    assert.equal(hace(-5), "now");
});

test("el nombre va antes que el primer mensaje, y las vacías no salen", () => {
    const sesiones = resumir(
        [info("a", "hola\n\nmundo"), info("b", "x", 2, "Con nombre"), info("c", "", 0), info("d", "", 0)],
        "d",
    );
    assert.deepEqual(sesiones.map(({ titulo }) => titulo), ["hola mundo", "Con nombre", ""]);
    assert.equal(sesiones[2]!.actual, true);
});

test("un título con secuencias de control no pinta la pantalla", () => {
    const { medio } = listaDeSesiones(resumir([info("a", "\x1b[2Jhola")], "b"), 0, theme);
    assert.ok(!medio[0]!.linea.includes("\x1b"));
});

test("moverse no se sale de la lista, y si la elegida desaparece vuelve a la primera", () => {
    const lista = listaDeSesiones(resumir([info("a", "x"), info("b", "y")], "a"), 0, theme);
    assert.equal(mover(lista, "new", -1), "new");
    assert.equal(mover(lista, "new", 1), "a");
    assert.equal(mover(lista, "a", Infinity), "all");
    assert.equal(vigente(lista, "borrada"), "new");
});
