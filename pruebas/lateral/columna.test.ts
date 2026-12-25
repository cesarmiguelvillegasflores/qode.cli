import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import type { Tarea } from "../../src/comun/tareas.ts";
import { ANCHO } from "../../src/extensiones/lateral/caja.ts";
import { anchoAlLado, anchoDeColumna, dibujarColumna, disponer, hayHueco } from "../../src/extensiones/lateral/columna.ts";
import type { Contenido } from "../../src/extensiones/lateral/columna.ts";
import type { Estado } from "../../src/extensiones/lateral/estado.ts";
import type { Panel } from "../../src/extensiones/lateral/paneles.ts";
import { PANELES } from "../../src/extensiones/lateral/paneles.ts";
import type { ArchivoVisto } from "../../src/extensiones/lateral/archivos.ts";
import type { Sesion } from "../../src/extensiones/lateral/sesiones.ts";
import { braille } from "../../src/comun/puntos.ts";

afterEach(() => ponerIdioma("en"));

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => `\x1b[7m${texto}\x1b[27m`,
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

const AHORA = Date.UTC(2026, 0, 20);
const SESIONES: Sesion[] = Array.from({ length: 12 }, (_, i) => ({
    id: `s${i}`,
    titulo: `Sesión ${i}.`,
    conNombre: false,
    modificada: AHORA - i * 3_600_000,
    actual: i === 0,
}));

const ARCHIVOS: ArchivoVisto[] = Array.from({ length: 5 }, (_, i) => ({
    ruta: `/p/${i}.ts`,
    visible: `${i}.ts`,
    deLaIa: i < 2,
    cambio: { ruta: `${i}.ts`, tipo: "modificado", mas: i, menos: 0 },
}));

function dibujar(cambio: Partial<Estado> = {}, tareas: Tarea[] = [], alto = 50, cerrados: Panel[] = ["archivos", "sesiones"], mas: Partial<Contenido> = {}) {
    const contenido: Contenido = {
        estado: { ...ESTADO, ...cambio },
        tareas,
        archivos: ARCHIVOS,
        sesiones: SESIONES,
        contraidos: new Set(cerrados),
        ahora: AHORA,
        ...mas,
    };
    const columna = dibujarColumna(contenido, alto, braille, theme, (t) => t);
    assert.ok(columna.lineas.length <= alto, `${columna.lineas.length} filas en ${alto}`);
    const lineas = columna.lineas.map(stripTerminalSequences);
    for (const linea of lineas) {
        assert.equal(visibleWidth(linea), anchoDeColumna(disponer(contenido, alto, theme)), JSON.stringify(linea));
    }
    return { ...columna, lineas, texto: lineas.join("\n") };
}

test("el estado enseña el proyecto, los cambios y las integraciones", () => {
    const lineas = dibujar().lineas.map((linea) => linea.slice(0, ANCHO));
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
    const zonasDe: Record<Panel, string> = { estado: "estado", todos: "tareas", archivos: "archivos", sesiones: "sesiones" };
    const teclas: Record<Panel, RegExp> = { estado: /alt\+s/, todos: /alt\+t/, archivos: /alt\+a/, sesiones: /alt\+r/ };
    for (let i = 0; i < 2 ** PANELES.length; i++) {
        const cerrados = PANELES.filter((_, bit) => i & (1 << bit));
        const { zonas, texto, botones } = dibujar({}, pasos(3, 1), 60, cerrados);
        for (const panel of PANELES) {
            const cerrado = cerrados.includes(panel);
            assert.equal(zonas.some(({ id }) => id === zonasDe[panel]), !cerrado);
            assert.match(texto, teclas[panel]);
            assert.equal(botones.filter((boton) => boton.panel === panel && boton.opcion === undefined).length, 1);
        }
        assert.equal(zonas.some(({ id }) => id === "contraidos"), cerrados.length > 0);
    }
    assert.doesNotMatch(dibujar({}, [], 60, [...PANELES]).texto, /[╭╮╰╯│─]/);
});

test("sin plan aprobado los todos dicen cómo conseguirlos, y también se contraen", () => {
    assert.match(dibujar().texto, /■ Todos ▸ ─+ alt\+t ─╮ +\n│ No steps yet\.[^]*shift\+tab/);
    ponerIdioma("es");
    assert.match(dibujar().texto, /Aún no hay pasos\./);
    assert.match(dibujar({}, [], 50, ["todos"]).texto, /  alt\+t  /);
});

test("los botones caen en el título de cada panel, en su icono y en cada sesión", () => {
    const { botones, lineas } = dibujar({}, pasos(3, 1), 60, ["todos"]);
    const trozo = (panel: Panel, opcion?: string) => {
        const { fila, alto, col, ancho } = botones.find((uno) => uno.panel === panel && uno.opcion === opcion)!;
        return lineas.slice(fila, fila + alto).map((linea) => linea.slice(col, col + ancho));
    };
    assert.match(trozo("estado").join(), /^╭─ ■ Status ▸/);
    assert.equal(trozo("todos").length, 5);
    assert.match(trozo("todos").at(-1)!, /alt\+t/);
    assert.match(trozo("archivos").join(), /■ Files ▸ · 5/);
    assert.match(trozo("archivos", "/p/1.ts").join(), /✦ 1\.ts +\+1/);
    assert.match(trozo("sesiones", "new").join(), /\+ New session/);
    assert.match(trozo("sesiones", "s0").join(), /● Sesión 0\. +now/);
    assert.match(trozo("sesiones", "s3").join(), /  Sesión 3\. +3h/);
    assert.match(trozo("sesiones", "all").join(), /\/resume/);
});

test("la sesión elegida siempre está a la vista y resaltada", () => {
    for (const { id, titulo } of SESIONES) {
        const foco = { panel: "sesiones", opcion: id } as const;
        const contraidos = new Set<Panel>(["estado", "todos", "archivos"]);
        const columna = dibujarColumna(
            { estado: ESTADO, tareas: [], archivos: ARCHIVOS, sesiones: SESIONES, contraidos, foco, ahora: AHORA },
            9,
            braille,
            theme,
            (t) => t,
        );
        assert.match(columna.lineas.join("\n"), new RegExp(`\\x1b\\[7m. ${titulo}`));
    }
});

test("si no caben todos, el último que se desplegó se ve y otro espera en la barra", () => {
    const visibles = (preferido: Panel) => {
        const { texto } = dibujar({}, pasos(8, 1), 18, [], { preferido });
        return ["Status ▸", "Todos ▸", "Files ▸", "Sessions ▸"].filter((titulo) => texto.includes(titulo));
    };
    assert.deepEqual(visibles("estado"), ["Status ▸", "Todos ▸"]);
    assert.deepEqual(visibles("sesiones"), ["Status ▸", "Sessions ▸"]);
    assert.deepEqual(visibles("archivos"), ["Status ▸", "Files ▸"]);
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
    for (let alto = 0; alto < 60; alto++) {
        for (let i = 0; i < 2 ** PANELES.length; i++) {
            const cerrados = PANELES.filter((_, bit) => i & (1 << bit));
            for (const preferido of PANELES) {
                for (const idioma of ["en", "es"] as const) {
                    ponerIdioma(idioma);
                    const { zonas } = dibujar({}, pasos(12, 5), alto, cerrados, { preferido });
                    // Con las filas mínimas de la terminal, el último abierto siempre se ve.
                    if (alto >= 18 && !cerrados.includes(preferido)) {
                        assert.ok(zonas.some(({ id }) => id === (preferido === "todos" ? "tareas" : preferido)));
                    }
                }
            }
        }
    }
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
