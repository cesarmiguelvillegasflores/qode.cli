import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { editadosPorIa } from "../../src/comun/ediciones.ts";
import { listaDeCambios, reunir } from "../../src/extensiones/lateral/cambios.ts";
import { INTERIOR } from "../../src/extensiones/lateral/caja.ts";
import { dibujarLista } from "../../src/extensiones/lateral/lista.ts";

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => texto,
    strikethrough: (texto: string) => `\x1b[9m${texto}\x1b[29m`,
} as any;

let ids = 0;
function llamada(name: string, path: unknown, isError: boolean | null = false): SessionEntry[] {
    const id = `t${ids++}`;
    const mensajes: object[] = [{ role: "assistant", content: [{ type: "toolCall", id, name, arguments: { path } }] }];
    if (isError !== null) {
        mensajes.push({ role: "toolResult", toolCallId: id, isError, content: [] });
    }
    return mensajes.map((message) => ({ type: "message", message })) as unknown as SessionEntry[];
}

function carpeta(t: TestContext) {
    const ruta = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(ruta, { recursive: true, force: true }));
    return ruta;
}

test("los del agente: solo edit y write que acabaron bien, sin repetir y el último primero", (t) => {
    const dir = carpeta(t);
    const entradas = [
        ...llamada("write", "a.ts"),
        ...llamada("edit", join(dir, "b.ts")),
        ...llamada("edit", "./a.ts"),
        ...llamada("edit", "fallo.ts", true),
        ...llamada("edit", "a-medias.ts", null),
        ...llamada("read", "leido.ts"),
        ...llamada("write", 7),
        ...llamada("write", "file://%zz"),
    ];
    assert.deepEqual(editadosPorIa(entradas, dir), [join(dir, "a.ts"), join(dir, "b.ts")]);
});

test("solo lo que hay sin confirmar, con los del agente marcados, también a través de un enlace", (t) => {
    const dir = carpeta(t);
    mkdirSync(join(dir, "real"));
    symlinkSync(join(dir, "real"), join(dir, "enlace"));
    ["a.ts", "ya.ts", "otro.ts"].forEach((nombre, i) => {
        writeFileSync(join(dir, "real", nombre), "");
        utimesSync(join(dir, "real", nombre), i + 1, i + 1);
    });
    const proyecto = join(dir, "enlace");
    const suyos = editadosPorIa(["a.ts", "ya.ts", "creado-y-borrado.ts"].flatMap((r) => llamada("write", r)), proyecto);
    const cambio = (ruta: string) => ({ ruta, tipo: "modificado", mas: 1, menos: 0 }) as const;
    const cambios = { raiz: join(dir, "real"), base: "x", archivos: [cambio("a.ts"), cambio("borrado.ts"), cambio("otro.ts")] };
    assert.deepEqual(
        reunir(suyos, cambios, proyecto).map(({ visible, deLaIa, cambio }) => [visible, deLaIa, !!cambio]),
        [["otro.ts", false, true], ["a.ts", true, true], ["borrado.ts", false, true]],
    );
    // Sin git quedan los del agente.
    assert.deepEqual(reunir(suyos, undefined, proyecto).map(({ visible }) => visible), ["ya.ts", "a.ts"]);
    // Con todo confirmado no queda ninguno.
    assert.deepEqual(reunir(suyos, { ...cambios, archivos: [] }, proyecto), []);
    // Los de fuera del proyecto llevan la ruta entera.
    const fuera = join(dir, "fuera.ts");
    writeFileSync(fuera, "");
    assert.equal(reunir([fuera], undefined, proyecto)[0]!.visible, fuera);
});

test("ninguna fila se sale, y las rutas no pueden pintar en la pantalla", () => {
    const visto = (ruta: string, mas: number) => ({
        ruta, visible: ruta, deLaIa: true, cambio: { ruta, tipo: "borrado", mas, menos: 12345 } as const,
    });
    const lista = listaDeCambios([visto("src/" + "carpeta/".repeat(9) + "a.ts", 99999), visto("\x1b[2J日.ts", 0)], theme);
    for (const { linea } of lista.medio) {
        assert.equal(visibleWidth(linea), INTERIOR);
        assert.ok(!linea.includes("\x1b[2J"));
    }
    assert.match(stripTerminalSequences(lista.medio[0]!.linea), /^✦ ….*a\.ts +\+99999 -12345$/);
    assert.match(lista.abajo[0]!.linea, /ctrl\+r/i);
});

test("solo enseña los 5 primeros, con el total de todos", () => {
    const archivos = Array.from({ length: 12 }, (_, i) => ({
        ruta: `/p/${i}.ts`, visible: `${i}.ts`, deLaIa: false,
        cambio: { ruta: `${i}.ts`, tipo: "modificado", mas: 1, menos: 0 } as const,
    }));
    const lista = listaDeCambios(archivos, theme);
    assert.deepEqual(lista.medio.map(({ id }) => id), [0, 1, 2, 3, 4].map((i) => `/p/${i}.ts`));
    assert.match(lista.abajo[0]!.linea, /\+12$/);
});

test("sin archivos lo dice, y no hay nada que elegir", () => {
    assert.deepEqual(dibujarLista(listaDeCambios([], theme), 5, undefined, theme), {
        lineas: ["No changes yet"], ids: [],
    });
});
