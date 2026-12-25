import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import type { Tarea } from "../../src/comun/tareas.ts";
import { ANCHO } from "../../src/extensiones/lateral/caja.ts";
import { anchoAlLado, anchoDeColumna, dibujarColumna, hayHueco } from "../../src/extensiones/lateral/columna.ts";
import type { Estado } from "../../src/extensiones/lateral/estado.ts";
import type { Panel } from "../../src/extensiones/lateral/paneles.ts";
import { braille } from "../../src/comun/puntos.ts";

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

function dibujar(cambio: Partial<Estado> = {}, tareas: Tarea[] = [], alto = 50, cerrados: Panel[] = []) {
    const contraidos = new Set(cerrados);
    const columna = dibujarColumna({ estado: { ...ESTADO, ...cambio }, tareas, contraidos }, alto, braille, theme, (t) => t);
    assert.ok(columna.lineas.length <= alto, `${columna.lineas.length} filas en ${alto}`);
    const lineas = columna.lineas.map(stripTerminalSequences);
    for (const linea of lineas) {
        assert.equal(visibleWidth(linea), anchoDeColumna(contraidos), JSON.stringify(linea));
    }
    return { ...columna, lineas, texto: lineas.join("\n") };
}

test("el estado enseña el proyecto, los cambios y las integraciones", () => {
    const { lineas } = dibujar();
    const fin = lineas.findIndex((linea) => linea.startsWith("╰")) + 1;
    assert.deepEqual(lineas.slice(0, fin), [
        "╭─ ■ Status ▸ ───────────────── alt+s ─╮",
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
    assert.match(texto, /■ Todos ▸ · 1 of 3 ─/);
    assert.match(texto, /✓ ~Paso 1\.~[^]*◐ Paso 2\. · a medias[^]*○ Paso 3\./);
});

test("cada panel se contrae por su cuenta y su icono pasa a la barra", () => {
    const solo = (...cerrados: Panel[]) => dibujar({}, pasos(3, 1), 50, cerrados);
    const ids = ({ zonas }: ReturnType<typeof solo>) =>
        zonas.map(({ id }) => id).filter((id) => ["estado", "tareas", "contraidos"].includes(id));

    assert.deepEqual(ids(solo()), ["estado", "tareas"]);
    assert.match(solo().texto, /Status ▸ ─+ alt\+s ─╮[^]*Todos ▸ · 1 of 3 ─+ alt\+t ─╮/);

    const conTodos = solo("estado");
    assert.deepEqual(ids(conTodos), ["tareas", "contraidos"]);
    assert.match(conTodos.texto, /╮ [^]*  alt\+s  /);
    assert.doesNotMatch(conTodos.texto, /Status/);

    const conEstado = solo("todos");
    assert.deepEqual(ids(conEstado), ["estado", "contraidos"]);
    assert.match(conEstado.texto, /  alt\+t  /);
    assert.doesNotMatch(conEstado.texto, /Paso/);

    const barra = solo("estado", "todos");
    assert.deepEqual(ids(barra), ["contraidos"]);
    assert.match(barra.texto, /alt\+s[^]*alt\+t/);
    assert.equal(visibleWidth(barra.lineas[0]!), 10);
    assert.doesNotMatch(barra.texto, /[╭╮╰╯│─]/);
});

test("sin plan aprobado los todos dicen cómo conseguirlos, y también se contraen", () => {
    assert.match(dibujar().texto, /■ Todos ▸ ─+ alt\+t ─╮\n│ No steps yet\.[^]*shift\+tab/);
    ponerIdioma("es");
    assert.match(dibujar().texto, /Aún no hay pasos\./);
    assert.match(dibujar({}, [], 50, ["todos"]).texto, /  alt\+t  /);
    for (let alto = 0; alto < 30; alto++) {
        dibujar({}, [], alto);
    }
});

test("los botones caen en el título de cada panel y en su icono", () => {
    const { botones, lineas } = dibujar({}, pasos(3, 1), 50, ["todos"]);
    const trozo = (panel: Panel) => {
        const { fila, alto, col, ancho } = botones.find((boton) => boton.panel === panel)!;
        return lineas.slice(fila, fila + alto).map((linea) => linea.slice(col, col + ancho));
    };
    assert.match(trozo("estado").join(), /^╭─ ■ Status ▸/);
    assert.equal(trozo("todos").length, 5);
    assert.match(trozo("todos").at(-1)!, /alt\+t/);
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
            dibujar({}, pasos(12, 5), alto, ["estado"]);
            dibujar({}, pasos(12, 5), alto, ["todos"]);
            dibujar({}, pasos(12, 5), alto, ["estado", "todos"]);
        }
    }
    assert.deepEqual(dibujar({}, [], 3).lineas, []);
});

test("lo demás se estrecha una sola vez, aunque unas partes midan otras", () => {
    const ancho = anchoAlLado(130, 130, ANCHO);
    assert.ok(ancho + ANCHO < 130);
    assert.equal(anchoAlLado(ancho, 130, ANCHO), ancho);
});

test("solo se ve con sitio", () => {
    assert.equal(hayHueco(110, 24), true);
    assert.equal(hayHueco(109, 50), false);
    assert.equal(hayHueco(200, 15), false);
});
