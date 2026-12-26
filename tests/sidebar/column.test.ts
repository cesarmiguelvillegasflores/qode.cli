import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import type { Task } from "../../src/shared/tasks.ts";
import { WIDTH } from "../../src/extensions/sidebar/box.ts";
import { MIN_ROWS, widthBeside, drawColumn, hasRoom } from "../../src/extensions/sidebar/column.ts";
import type { Content } from "../../src/extensions/sidebar/column.ts";
import type { Status } from "../../src/extensions/sidebar/status.ts";
import type { SeenFile } from "../../src/extensions/sidebar/changes.ts";

afterEach(() => setLanguage("en"));

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => `\x1b[7m${text}\x1b[27m`,
    bold: (text: string) => text,
    strikethrough: (text: string) => `~${text}~`,
} as any;

const STATUS: Status = {
    project: "proyecto",
    folder: "~/código/proyecto",
    branch: "main",
    model: "modelo-a",
    level: "high",
    mode: "plan",
    session: "Arreglar el login",
    mcp: [{ name: "docs", status: "list" }, { name: "sentry", status: "down" }],
    plugins: [{ name: "omarchy", status: "list" }],
};

const steps = (n: number, current: number): Task[] =>
    Array.from({ length: n }, (_, i) => ({
        title: `Paso ${i + 1}.`,
        status: i < current ? "completed" : i === current ? "in_progress" : "pending",
    }));

const FILES: SeenFile[] = Array.from({ length: 5 }, (_, i) => ({
    path: `/p/${i}.ts`,
    visible: `${i}.ts`,
    byAi: i < 2,
    change: { path: `${i}.ts`, kind: "modified", more: i, less: 0 },
}));

// Las filas de la columna en la terminal más baja con paneles.
const MIN_HEIGHT = MIN_ROWS - 2;

function draw(change: Partial<Status> = {}, tasks: Task[] = [], height = 50, more: Partial<Content> = {}) {
    const content: Content = { status: { ...STATUS, ...change }, tasks, processes: [], files: FILES, ...more };
    const column = drawColumn(content, height, theme, (t) => t);
    assert.ok(column.lines.length <= height, `${column.lines.length} filas en ${height}`);
    const lines = column.lines.map(stripTerminalSequences);
    for (const line of lines) {
        assert.equal(visibleWidth(line), WIDTH, JSON.stringify(line));
    }
    return { ...column, raw: column.lines.join("\n"), lines, text: lines.join("\n") };
}

test("STATS enseña el proyecto, la sesión y las integraciones", () => {
    const lines = draw().lines;
    const start = lines.findIndex((line) => line.startsWith("╭"));
    const end = lines.findIndex((line) => line.startsWith("╰")) + 1;
    assert.deepEqual(lines.slice(start, end), [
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
    setLanguage("es");
    const { text } = draw({}, steps(3, 1));
    assert.match(text, /■ ESTADO ─[^]*■ CAMBIOS ─[^]*■ TAREAS ─+ 1 de 3 ─╮/);
});

test("empiezan arriba, haya los paneles que haya", () => {
    for (const tasks of [[], steps(3, 1)]) {
        assert.match(draw({}, tasks).lines[0]!, /STATS/);
    }
});

test("todos los paneles se ven siempre que hay columna", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (let height = MIN_HEIGHT; height < 60; height++) {
            for (const tasks of [[], steps(1, 0), steps(12, 5)]) {
                for (const files of [undefined, [], FILES]) {
                    const ids = draw({}, tasks, height, { files }).zones.map(({ id }) => id);
                    for (const zone of ["status", "session", "changes"]) {
                        assert.ok(ids.includes(zone), `${zone} en ${height}`);
                    }
                    assert.equal(ids.includes("tasks"), tasks.length > 0);
                }
            }
        }
    }
});

test("cada zona empieza en su título", () => {
    const { lines, zones } = draw({}, steps(2, 0));
    const chunk = (id: string) => {
        const { row, col, width } = zones.find((zone) => zone.id === id)!;
        return lines[row]!.slice(col, col + width);
    };
    assert.match(chunk("status"), /STATS/);
    assert.match(chunk("session"), /Session/);
    assert.match(chunk("integrations"), /MCP/);
    assert.match(chunk("tasks"), /TASKS/);
});

test("sin repositorio o sin modelo lo dice o lo omite", () => {
    const outside = draw({ branch: undefined, model: undefined }).text;
    assert.doesNotMatch(outside, /Branch|high/);
    assert.match(outside, /none · \/login/);
    assert.match(draw({ mcp: [] }).text, /MCP +none/);
});

test("cuenta las integraciones que no caben", () => {
    const mcp = Array.from({ length: 30 }, (_, i) => ({ name: `servidor-${i}`, status: "list" as const }));
    const { text } = draw({ mcp });
    const views = text.match(/servidor-/g)!.length;
    assert.match(text, new RegExp(`\\+${30 - views} more`));
});

test("nada se sale aunque los nombres sean larguísimos o anchos, en los dos idiomas", () => {
    const long = "日x".repeat(60);
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        draw(
            {
                project: long,
                folder: long,
                branch: long,
                model: long,
                session: long,
                level: "minimal",
                mcp: [{ name: long, status: "list" }, { name: `a\x1b[2J${long}`, status: "down" }],
            },
            [{ title: long, status: "in_progress", note: long }, { title: "a\nb\x1b[31m", status: "pending" }],
        );
    }
});

test("los todos tachan lo hecho y llevan la cuenta", () => {
    const tasks = steps(3, 1);
    tasks[1]!.note = "a medias";
    const { text } = draw({}, tasks);
    assert.match(text, /■ TASKS ─+ 1 of 3 ─╮/);
    assert.match(text, /✓ ~Paso 1\.~[^]*◐ Paso 2\. · a medias[^]*○ Paso 3\./);
});

test("los paneles van pegados, con lo que hay en cada uno en su esquina", () => {
    const { lines, text } = draw({}, steps(3, 1));
    assert.ok(lines.every((line) => line.trim() !== ""));
    assert.match(text, /■ CHANGES ─+ 5 files · alt\+a ─╮/);
    assert.match(draw({}, [], 50, { files: [] }).text, /■ CHANGES ─+ alt\+a ─╮/);
});

const servers = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ pid: i, start: i, command: `npm run dev${i}`, from: Date.now() - 119_000, isPaused: false }));

test("los procesos dicen qué son y cuánto llevan, y sin ellos no está su panel", () => {
    const { text } = draw({}, steps(2, 0), 50, { processes: servers(2) });
    assert.match(text, /■ CHANGES [^]*■ PROCESSES ─+ 2 running · alt\+s ─╮\n│ ● npm run dev0 +2m │\n│ ● npm run dev1 +2m │[^]*■ TASKS /);
    assert.doesNotMatch(draw().text, /PROCESSES/);
    const long = [{ pid: 1, start: 1, isPaused: false, command: `a\x1b[2J\n${"日x".repeat(60)}`, from: 0 }];
    draw({}, [], 50, { processes: long });
});

test("uno en pausa lo dice y no cuenta, y cada uno abre el suyo", () => {
    const [oneItem, two] = servers(2);
    const { text, buttons } = draw({}, [], 50, { processes: [oneItem!, { ...two!, isPaused: true }] });
    assert.match(text, /1 running[^]*● npm run dev0 +2m │\n│ ○ npm run dev1 +paused │/);
    const theirItems = buttons.flatMap(({ action }) => (action.kind === "processes" ? [action.pid] : []));
    assert.deepEqual(theirItems, [0, 1]);
});

test("los cuatro paneles caben en la terminal más baja, y dice cuántos procesos faltan", () => {
    const { text, zones } = draw({}, steps(12, 5), MIN_HEIGHT, { processes: servers(9) });
    for (const zone of ["status", "changes", "processes", "tasks"]) {
        assert.ok(zones.some(({ id }) => id === zone), zone);
    }
    assert.match(text, /9 running/);
    assert.match(draw({}, [], 24, { processes: servers(30) }).text, /dev0 [^]*↓ \d+ more/);
});

test("los todos van debajo de los demás, y sin pasos no están", () => {
    const ids = (tasks: Task[]) =>
        draw({}, tasks).zones.map(({ id }) => id).filter((id) => ["status", "changes", "tasks"].includes(id));
    assert.deepEqual(ids([]), ["status", "changes"]);
    assert.deepEqual(ids(steps(2, 0)), ["status", "changes", "tasks"]);
});

test("una sesión sin mensajes es nueva, y una larga deja sitio a su atajo", () => {
    assert.match(draw({ session: "" }).text, /│ Session  New session +alt\+r │/);
    assert.match(draw({ session: "a".repeat(90) }).text, /│ Session  a+…  alt\+r │/);
});

test("los botones caen en la sesión y en cada cambio, y los títulos no se pulsan", () => {
    for (const height of [MIN_HEIGHT, 60]) {
        const { buttons, lines } = draw({}, steps(3, 1), height);
        const chunks = buttons.map(({ action, row, height }) => [
            action.kind === "change" ? action.option : action.kind,
            lines.slice(row, row + height).join("\n"),
        ]);
        const de = new Map(chunks as [string, string][]);
        assert.match(de.get("sessions")!, /Session[^]*Arreglar el/);
        assert.match(de.get("/p/0.ts")!, /✦ 0\.ts/);
        assert.match(de.get("all")!, /ctrl\+r/);
        assert.ok(chunks.every(([, chunk]) => !chunk!.includes("■")));
    }
});

test("el cambio elegido siempre está a la vista y resaltado", () => {
    for (const { path, visible } of FILES) {
        const { raw } = draw({}, [], MIN_HEIGHT, { focus: { option: path } });
        assert.match(raw, new RegExp(`\\x1b\\[7m. ${visible}`));
    }
});

test("si no caben todos los pasos, enseña los de alrededor del actual", () => {
    const { text } = draw({}, steps(30, 15), 26);
    assert.match(text, /◐ Paso 16\./);
    const before = Number(/↑ (\d+) more/.exec(text)![1]);
    const after = Number(/↓ (\d+) more/.exec(text)![1]);
    assert.equal(before + after + text.match(/Paso/g)!.length, 30);
    assert.match(draw({}, steps(30, 30), 26).text, /Paso 30\./);
});

test("con poco alto resume el estado antes que los todos, y nunca se pasa", () => {
    assert.doesNotMatch(draw({}, steps(2, 0), MIN_HEIGHT).text, /Plugins/);
    assert.match(draw({}, steps(2, 0), MIN_HEIGHT).text, /Paso 2\./);
    for (let height = 0; height < 60; height++) {
        draw({}, steps(12, 5), height);
    }
});

test("lo demás se estrecha una sola vez, aunque unas partes midan otras", () => {
    const width = widthBeside(130, 130);
    assert.ok(width + WIDTH < 130);
    assert.equal(widthBeside(width, 130), width);
});

test("solo se ve con sitio", () => {
    assert.equal(hasRoom(114, 21), true);
    assert.equal(hasRoom(113, 50), false);
    assert.equal(hasRoom(200, 15), false);
});
