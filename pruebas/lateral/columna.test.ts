import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { ponerIdioma } from "../../src/comun/idioma.ts";
import type { Tarea } from "../../src/comun/tareas.ts";
import { ANCHO } from "../../src/extensiones/lateral/caja.ts";
import { FILAS_MINIMAS, anchoAlLado, dibujarColumna, hayHueco } from "../../src/extensiones/lateral/columna.ts";
import type { Contenido } from "../../src/extensiones/lateral/columna.ts";
import type { Estado } from "../../src/extensiones/lateral/estado.ts";
import type { ArchivoVisto } from "../../src/extensiones/lateral/cambios.ts";

afterEach(() => ponerIdioma("en"));

const theme = {
    fg: (_c: string, texto: string) => texto,
    bg: (_c: string, texto: string) => `\x1b[7m${texto}\x1b[27m`,
    bold: (texto: string) => texto,
    strikethrough: (texto: string) => `~${texto}~`,
} as any;

const ESTADO: Estado = {
    proyecto: "proyecto",
    carpeta: "~/código/proyecto",
    rama: "main",
    modelo: "modelo-a",
    nivel: "high",
    modo: "plan",
    sesion: "Arreglar el login",
    mcp: [{ nombre: "docs", estado: "lista" }, { nombre: "sentry", estado: "caida" }],
    plugins: [{ nombre: "omarchy", estado: "lista" }],
};

const pasos = (n: number, actual: number): Tarea[] =>
    Array.from({ length: n }, (_, i) => ({
        titulo: `Paso ${i + 1}.`,
        estado: i < actual ? "completed" : i === actual ? "in_progress" : "pending",
    }));

const ARCHIVOS: ArchivoVisto[] = Array.from({ length: 5 }, (_, i) => ({
    ruta: `/p/${i}.ts`,
    visible: `${i}.ts`,
    deLaIa: i < 2,
    cambio: { ruta: `${i}.ts`, tipo: "modificado", mas: i, menos: 0 },
}));

// Las filas de la columna en la terminal más baja con paneles.
const ALTO_MINIMO = FILAS_MINIMAS - 2;

function dibujar(cambio: Partial<Estado> = {}, tareas: Tarea[] = [], alto = 50, mas: Partial<Contenido> = {}) {
    const contenido: Contenido = { estado: { ...ESTADO, ...cambio }, tareas, procesos: [], archivos: ARCHIVOS, ...mas };
    const columna = dibujarColumna(contenido, alto, theme, (t) => t);
    assert.ok(columna.lineas.length <= alto, `${columna.lineas.length} filas en ${alto}`);
    const lineas = columna.lineas.map(stripTerminalSequences);
    for (const linea of lineas) {
        assert.equal(visibleWidth(linea), ANCHO, JSON.stringify(linea));
    }
    return { ...columna, crudo: columna.lineas.join("\n"), lineas, texto: lineas.join("\n") };
}

test("STATS enseña el proyecto, la sesión y las integraciones", () => {
    const lineas = dibujar().lineas;
    const inicio = lineas.findIndex((linea) => linea.startsWith("╭"));
    const fin = lineas.findIndex((linea) => linea.startsWith("╰")) + 1;
    assert.deepEqual(lineas.slice(inicio, fin), [
        "╭─ ■ STATS ────────────────────────────────────────╮",
        "│ Project  proyecto                                │",
        "│ Path     ~/código/proyecto                       │",
        "│ Branch   main                              alt+g │",
        "│ Model    modelo-a · high                         │",
        "│ Mode     plan                                    │",
        "│ Session  Arreglar el login                 alt+r │",
        "│ MCP      ● docs  ○ sentry                        │",
        "│ Plugins  ● omarchy                               │",
        "╰──────────────────────────────────────────────────╯",
    ]);
});

test("los títulos de los paneles se traducen", () => {
    ponerIdioma("es");
    const { texto } = dibujar({}, pasos(3, 1));
    assert.match(texto, /■ ESTADO ─[^]*■ CAMBIOS ─[^]*■ TAREAS ─+ 1 de 3 ─╮/);
});

test("empiezan arriba, haya los paneles que haya", () => {
    for (const tareas of [[], pasos(3, 1)]) {
        assert.match(dibujar({}, tareas).lineas[0]!, /STATS/);
    }
});

test("todos los paneles se ven siempre que hay columna", () => {
    for (const idioma of ["en", "es"] as const) {
        ponerIdioma(idioma);
        for (let alto = ALTO_MINIMO; alto < 60; alto++) {
            for (const tareas of [[], pasos(1, 0), pasos(12, 5)]) {
                for (const archivos of [undefined, [], ARCHIVOS]) {
                    const ids = dibujar({}, tareas, alto, { archivos }).zonas.map(({ id }) => id);
                    for (const zona of ["estado", "sesion", "cambios"]) {
                        assert.ok(ids.includes(zona), `${zona} en ${alto}`);
                    }
                    assert.equal(ids.includes("tareas"), tareas.length > 0);
                }
            }
        }
    }
});

test("cada zona empieza en su título", () => {
    const { lineas, zonas } = dibujar({}, pasos(2, 0));
    const trozo = (id: string) => {
        const { fila, col, ancho } = zonas.find((zona) => zona.id === id)!;
        return lineas[fila]!.slice(col, col + ancho);
    };
    assert.match(trozo("estado"), /STATS/);
    assert.match(trozo("sesion"), /Session/);
    assert.match(trozo("integraciones"), /MCP/);
    assert.match(trozo("tareas"), /TASKS/);
});

test("sin repositorio o sin modelo lo dice o lo omite", () => {
    const fuera = dibujar({ rama: undefined, modelo: undefined }).texto;
    assert.doesNotMatch(fuera, /Branch|high/);
    assert.match(fuera, /none · \/login/);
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
                proyecto: largo,
                carpeta: largo,
                rama: largo,
                modelo: largo,
                sesion: largo,
                nivel: "minimal",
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
    assert.match(texto, /■ TASKS ─+ 1 of 3 ─╮/);
    assert.match(texto, /✓ ~Paso 1\.~[^]*◐ Paso 2\. · a medias[^]*○ Paso 3\./);
});

test("los paneles van pegados, con lo que hay en cada uno en su esquina", () => {
    const { lineas, texto } = dibujar({}, pasos(3, 1));
    assert.ok(lineas.every((linea) => linea.trim() !== ""));
    assert.match(texto, /■ CHANGES ─+ 5 files · alt\+a ─╮/);
    assert.match(dibujar({}, [], 50, { archivos: [] }).texto, /■ CHANGES ─+ alt\+a ─╮/);
});

const servidores = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ pid: i, inicio: i, comando: `npm run dev${i}`, desde: Date.now() - 119_000, pausado: false }));

test("los procesos dicen qué son y cuánto llevan, y sin ellos no está su panel", () => {
    const { texto } = dibujar({}, pasos(2, 0), 50, { procesos: servidores(2) });
    assert.match(texto, /■ CHANGES [^]*■ PROCESSES ─+ 2 running · alt\+s ─╮\n│ ● npm run dev0 +2m │\n│ ● npm run dev1 +2m │[^]*■ TASKS /);
    assert.doesNotMatch(dibujar().texto, /PROCESSES/);
    const largo = [{ pid: 1, inicio: 1, pausado: false, comando: `a\x1b[2J\n${"日x".repeat(60)}`, desde: 0 }];
    dibujar({}, [], 50, { procesos: largo });
});

test("uno en pausa lo dice y no cuenta, y cada uno abre el suyo", () => {
    const [uno, dos] = servidores(2);
    const { texto, botones } = dibujar({}, [], 50, { procesos: [uno!, { ...dos!, pausado: true }] });
    assert.match(texto, /1 running[^]*● npm run dev0 +2m │\n│ ○ npm run dev1 +paused │/);
    const suyos = botones.flatMap(({ accion }) => (accion.tipo === "procesos" ? [accion.pid] : []));
    assert.deepEqual(suyos, [0, 1]);
});

test("los cuatro paneles caben en la terminal más baja, y dice cuántos procesos faltan", () => {
    const { texto, zonas } = dibujar({}, pasos(12, 5), ALTO_MINIMO, { procesos: servidores(9) });
    for (const zona of ["estado", "cambios", "procesos", "tareas"]) {
        assert.ok(zonas.some(({ id }) => id === zona), zona);
    }
    assert.match(texto, /9 running/);
    assert.match(dibujar({}, [], 24, { procesos: servidores(30) }).texto, /dev0 [^]*↓ \d+ more/);
});

test("los todos van debajo de los demás, y sin pasos no están", () => {
    const ids = (tareas: Tarea[]) =>
        dibujar({}, tareas).zonas.map(({ id }) => id).filter((id) => ["estado", "cambios", "tareas"].includes(id));
    assert.deepEqual(ids([]), ["estado", "cambios"]);
    assert.deepEqual(ids(pasos(2, 0)), ["estado", "cambios", "tareas"]);
});

test("una sesión sin mensajes es nueva, y una larga deja sitio a su atajo", () => {
    assert.match(dibujar({ sesion: "" }).texto, /│ Session  New session +alt\+r │/);
    assert.match(dibujar({ sesion: "a".repeat(90) }).texto, /│ Session  a+…  alt\+r │/);
});

test("los botones caen en la sesión y en cada cambio, y los títulos no se pulsan", () => {
    for (const alto of [ALTO_MINIMO, 60]) {
        const { botones, lineas } = dibujar({}, pasos(3, 1), alto);
        const trozos = botones.map(({ accion, fila, alto }) => [
            accion.tipo === "cambio" ? accion.opcion : accion.tipo,
            lineas.slice(fila, fila + alto).join("\n"),
        ]);
        const de = new Map(trozos as [string, string][]);
        assert.match(de.get("sesiones")!, /Session[^]*Arreglar el/);
        assert.match(de.get("/p/0.ts")!, /✦ 0\.ts/);
        assert.match(de.get("all")!, /ctrl\+r/);
        assert.ok(trozos.every(([, trozo]) => !trozo!.includes("■")));
    }
});

test("el cambio elegido siempre está a la vista y resaltado", () => {
    for (const { ruta, visible } of ARCHIVOS) {
        const { crudo } = dibujar({}, [], ALTO_MINIMO, { foco: { opcion: ruta } });
        assert.match(crudo, new RegExp(`\\x1b\\[7m. ${visible}`));
    }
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
    assert.doesNotMatch(dibujar({}, pasos(2, 0), ALTO_MINIMO).texto, /Plugins/);
    assert.match(dibujar({}, pasos(2, 0), ALTO_MINIMO).texto, /Paso 2\./);
    for (let alto = 0; alto < 60; alto++) {
        dibujar({}, pasos(12, 5), alto);
    }
});

test("lo demás se estrecha una sola vez, aunque unas partes midan otras", () => {
    const ancho = anchoAlLado(130, 130);
    assert.ok(ancho + ANCHO < 130);
    assert.equal(anchoAlLado(ancho, 130), ancho);
});

test("solo se ve con sitio", () => {
    assert.equal(hayHueco(114, 21), true);
    assert.equal(hayHueco(113, 50), false);
    assert.equal(hayHueco(200, 15), false);
});
