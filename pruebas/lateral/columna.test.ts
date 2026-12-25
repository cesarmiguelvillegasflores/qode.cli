import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import type { Tarea } from "../../src/comun/tareas.ts";
import { ANCHO } from "../../src/extensiones/lateral/caja.ts";
import { anchoAlLado, dibujarColumna, hayHueco } from "../../src/extensiones/lateral/columna.ts";
import type { Estado } from "../../src/extensiones/lateral/estado.ts";

afterEach(() => ponerIdioma("en"));

const theme = {
    fg: (_c: string, texto: string) => texto,
    bold: (texto: string) => texto,
    strikethrough: (texto: string) => `~${texto}~`,
} as any;

const ESTADO: Estado = {
    carpeta: "~/proyecto",
    rama: "main",
    modelo: "modelo-a",
    nivel: "high",
    modo: "plan",
    cambios: { archivos: 2, mas: 70, menos: 3 },
    mcp: [{ nombre: "docs", estado: "lista" }, { nombre: "sentry", estado: "caida" }],
    plugins: [{ nombre: "omarchy", estado: "lista" }],
};

const pasos = (n: number, actual: number): Tarea[] =>
    Array.from({ length: n }, (_, i) => ({
        titulo: `Paso ${i + 1}.`,
        estado: i < actual ? "completed" : i === actual ? "in_progress" : "pending",
    }));

function dibujar(cambio: Partial<Estado> = {}, tareas: Tarea[] = [], alto = 50, plegado = false) {
    const columna = dibujarColumna({ estado: { ...ESTADO, ...cambio }, tareas, plegado }, alto, theme, (t) => t);
    assert.ok(columna.lineas.length <= alto, `${columna.lineas.length} filas en ${alto}`);
    const lineas = columna.lineas.map(stripTerminalSequences);
    for (const linea of lineas) {
        assert.equal(visibleWidth(linea), ANCHO, JSON.stringify(linea));
    }
    return { ...columna, lineas, texto: lineas.join("\n") };
}

test("el estado enseña el proyecto, los cambios y las integraciones", () => {
    const { lineas } = dibujar();
    assert.deepEqual(lineas, [
        "╭─ ■ Status ───────────────────────────╮",
        "│ Project                              │",
        "│  ~/proyecto                          │",
        "│  Branch  main                        │",
        "│  Model   modelo-a · high             │",
        "│  Mode    plan                        │",
        "│                                      │",
        "│ Changes                              │",
        "│  2 files · +70 -3                    │",
        "│  /qode:changes · ctrl+r              │",
        "│                                      │",
        "│ Integrations                         │",
        "│  MCP      ● docs  ○ sentry           │",
        "│  Plugins  ● omarchy                  │",
        "╰──────────────────────────────────────╯",
    ]);
});

test("cada zona empieza en su título", () => {
    const { lineas, zonas } = dibujar({}, pasos(2, 0));
    const trozo = (id: string) => {
        const { fila, col, ancho } = zonas.find((zona) => zona.id === id)!;
        return lineas[fila]!.slice(col, col + ancho);
    };
    assert.match(trozo("estado"), /Status/);
    assert.match(trozo("cambios"), /Changes/);
    assert.match(trozo("integraciones"), /Integrations/);
    assert.match(trozo("tareas"), /Todos/);
});

test("sin repositorio, sin modelo o sin cambios lo dice o lo omite", () => {
    const fuera = dibujar({ rama: undefined, cambios: undefined, modelo: undefined }).texto;
    assert.doesNotMatch(fuera, /Branch|Changes|high/);
    assert.match(fuera, /none · \/login/);
    assert.match(dibujar({ cambios: { archivos: 0, mas: 0, menos: 0 } }).texto, /Nothing to commit/);
    assert.match(dibujar({ mcp: [] }).texto, /MCP +none/);
});

test("cuenta las integraciones que no caben", () => {
    const mcp = Array.from({ length: 30 }, (_, i) => ({ nombre: `servidor-${i}`, estado: "lista" as const }));
    const { texto } = dibujar({ mcp });
    const vistas = texto.match(/servidor-/g)!.length;
    assert.match(texto, new RegExp(`\\+${30 - vistas} more`));
});

test("nada se sale aunque los nombres sean larguísimos o anchos, en los dos idiomas", () => {
    const largo = "日x".repeat(60);
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        dibujar(
            {
                carpeta: largo,
                rama: largo,
                modelo: largo,
                nivel: "minimal",
                cambios: { archivos: 12345, mas: 1234567, menos: 1234567 },
                mcp: [{ nombre: largo, estado: "lista" }, { nombre: `a\x1b[2J${largo}`, estado: "caida" }],
            },
            [{ titulo: largo, estado: "in_progress", nota: largo }, { titulo: "a\nb\x1b[31m", estado: "pending" }],
        );
    }
});

test("los todos tachan lo hecho y llevan la cuenta", () => {
    const tareas = pasos(3, 1);
    tareas[1]!.nota = "a medias";
    const { texto } = dibujar({}, tareas);
    assert.match(texto, /■ Todos ▾ · 1 of 3 ─/);
    assert.match(texto, /✓ ~Paso 1\.~[^]*◐ Paso 2\. · a medias[^]*○ Paso 3\./);
    assert.doesNotMatch(dibujar().texto, /Todos/);
});

test("plegados solo queda el título", () => {
    const { texto, lineas, filaTodos } = dibujar({}, pasos(3, 1), 50, true);
    assert.match(texto, /■ Todos ▸ · 1 of 3 ─/);
    assert.doesNotMatch(texto, /Paso/);
    assert.match(lineas[filaTodos!]!, /Todos/);
});

test("si no caben todos los pasos, enseña los de alrededor del actual", () => {
    const { texto } = dibujar({}, pasos(30, 15), 26);
    assert.match(texto, /◐ Paso 16\./);
    const antes = Number(/↑ (\d+) more/.exec(texto)![1]);
    const despues = Number(/↓ (\d+) more/.exec(texto)![1]);
    assert.equal(antes + despues + texto.match(/Paso/g)!.length, 30);
    assert.match(dibujar({}, pasos(30, 30), 26).texto, /Paso 30\./);
});

test("con poco alto resume el estado antes que los todos, y nunca se pasa", () => {
    assert.doesNotMatch(dibujar({}, pasos(4, 0), 20).texto, /Integrations/);
    assert.match(dibujar({}, pasos(4, 0), 20).texto, /Paso 4\./);
    for (let alto = -3; alto < 45; alto++) {
        if (alto >= 0) {
            dibujar({}, pasos(12, 5), alto);
            dibujar({}, pasos(12, 5), alto, true);
        }
    }
    assert.deepEqual(dibujar({}, [], 3).lineas, []);
});

test("lo demás se estrecha una sola vez, aunque unas partes midan otras", () => {
    const ancho = anchoAlLado(130, 130);
    assert.ok(ancho + ANCHO < 130);
    assert.equal(anchoAlLado(ancho, 130), ancho);
});

test("solo se ve con sitio", () => {
    assert.equal(hayHueco(110, 24), true);
    assert.equal(hayHueco(109, 50), false);
    assert.equal(hayHueco(200, 15), false);
});
