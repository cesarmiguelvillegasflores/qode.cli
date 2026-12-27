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
    profile: { name: "balanced", source: "project" },
    project: "project",
    folder: "~/déjavu/project",
    branch: "main",
    model: "model-a",
    level: "high",
    mode: "plan",
    session: "Fix the login",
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

// The column's rows on the lowest terminal with panels.
const MIN_HEIGHT = MIN_ROWS - 2;

function draw(change: Partial<Status> = {}, tasks: Task[] = [], height = 50, more: Partial<Content> = {}) {
    const content: Content = { status: { ...STATUS, ...change }, tasks, processes: [], files: FILES, ...more };
    const column = drawColumn(content, height, theme, (t) => t);
    assert.ok(column.lines.length <= height, `${column.lines.length} rows in ${height}`);
    const lines = column.lines.map(stripTerminalSequences);
    for (const line of lines) {
        assert.equal(visibleWidth(line), WIDTH, JSON.stringify(line));
    }
    return { ...column, raw: column.lines.join("\n"), lines, text: lines.join("\n") };
}

test("STATS shows the project, the session and the integrations", () => {
    const lines = draw().lines;
    const start = lines.findIndex((line) => line.startsWith("╭"));
    const end = lines.findIndex((line) => line.startsWith("╰")) + 1;
    assert.deepEqual(lines.slice(start, end), [
        "╭─ ■ STATS ────────────────────────────────────────╮",
        "│ Project  project                                 │",
        "│ Path     ~/déjavu/project                        │",
        "│ Branch   main                              alt+g │",
        "│ Model    model-a · high                          │",
        "│ Profile  Balanced · project                      │",
        "│ Mode     plan                                    │",
        "│ Session  Fix the login                     alt+r │",
        "│                                                  │",
        "│ MCP      ● docs  ○ sentry                  alt+e │",
        "│ Plugins  ● omarchy                               │",
        "╰──────────────────────────────────────────────────╯",
    ]);
});

test("the panels' titles are translated", () => {
    setLanguage("es");
    const { text } = draw({}, steps(3, 1));
    assert.match(text, /■ ESTADO ─[^]*■ CAMBIOS ─[^]*■ TAREAS ─+ 1 de 3 ─╮/);
});

test("they start at the top, whatever panels there are", () => {
    for (const tasks of [[], steps(3, 1)]) {
        assert.match(draw({}, tasks).lines[0]!, /STATS/);
    }
});

test("all the panels are always seen whenever there is a column", () => {
    for (const language of ["en", "es"] as const) {
        setLanguage(language);
        for (let height = MIN_HEIGHT; height < 60; height++) {
            for (const tasks of [[], steps(1, 0), steps(12, 5)]) {
                for (const files of [undefined, [], FILES]) {
                    const ids = draw({}, tasks, height, { files }).zones.map(({ id }) => id);
                    for (const zone of ["status", "session", "changes"]) {
                        assert.ok(ids.includes(zone), `${zone} at ${height}`);
                    }
                    assert.equal(ids.includes("tasks"), tasks.length > 0);
                }
            }
        }
    }
});

test("each zone starts at its title", () => {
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

test("without a repository or without a model it says so or leaves it out", () => {
    const outside = draw({ branch: undefined, model: undefined }).text;
    assert.doesNotMatch(outside, /Branch|high/);
    assert.match(outside, /none · \/login/);
    assert.match(draw({ mcp: [] }).text, /MCP +none/);
});

test("only the first three of each list are shown, with the key that shows the rest", () => {
    const list = (kind: string) =>
        Array.from({ length: 5 }, (_, i) => ({ name: `${kind}-${i}`, status: "list" as const }));
    const { text } = draw({ mcp: list("server"), plugins: list("plugin") });
    assert.deepEqual(text.match(/server-\d/g), ["server-0", "server-1", "server-2"]);
    assert.deepEqual(text.match(/plugin-\d/g), ["plugin-0", "plugin-1", "plugin-2"]);
    assert.equal(text.match(/\+2 more/g)!.length, 2);
    // The key of the screen with all of them, once, at the top of both.
    assert.equal(text.match(/alt\+e/g)!.length, 1);
    assert.match(text, /MCP[^\n]*alt\+e/);
});

test("nothing goes off even if the names are very long or wide, in both languages", () => {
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

test("the todos cross out what is done and keep the count", () => {
    const tasks = steps(3, 1);
    tasks[1]!.note = "a medias";
    const { text } = draw({}, tasks);
    assert.match(text, /■ TASKS ─+ 1 of 3 ─╮/);
    assert.match(text, /✓ ~Paso 1\.~[^]*◐ Paso 2\. · a medias[^]*○ Paso 3\./);
});

test("the panels are stacked, with what each has in its corner", () => {
    const { lines, text } = draw({}, steps(3, 1));
    assert.ok(lines.every((line) => line.trim() !== ""));
    assert.match(text, /■ CHANGES ─+ 5 files · alt\+a ─╮/);
    assert.match(draw({}, [], 50, { files: [] }).text, /■ CHANGES ─+ alt\+a ─╮/);
});

const servers = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ pid: i, start: i, command: `npm run dev${i}`, from: Date.now() - 119_000, isPaused: false }));

test("the processes say what they are and how long they have run, and without them their panel is not there", () => {
    const { text } = draw({}, steps(2, 0), 50, { processes: servers(2) });
    assert.match(text, /■ CHANGES [^]*■ PROCESSES ─+ 2 running · alt\+s ─╮\n│ ● npm run dev0 +2m │\n│ ● npm run dev1 +2m │[^]*■ TASKS /);
    assert.doesNotMatch(draw().text, /PROCESSES/);
    const long = [{ pid: 1, start: 1, isPaused: false, command: `a\x1b[2J\n${"日x".repeat(60)}`, from: 0 }];
    draw({}, [], 50, { processes: long });
});

test("a paused one says so and does not count, and each opens its own", () => {
    const [oneItem, two] = servers(2);
    const { text, buttons } = draw({}, [], 50, { processes: [oneItem!, { ...two!, isPaused: true }] });
    assert.match(text, /1 running[^]*● npm run dev0 +2m │\n│ ○ npm run dev1 +paused │/);
    const theirItems = buttons.flatMap(({ action }) => (action.kind === "processes" ? [action.pid] : []));
    assert.deepEqual(theirItems, [0, 1]);
});

test("the four panels fit on the lowest terminal, and it says how many processes are missing", () => {
    const { text, zones } = draw({}, steps(12, 5), MIN_HEIGHT, { processes: servers(9) });
    for (const zone of ["status", "changes", "processes", "tasks"]) {
        assert.ok(zones.some(({ id }) => id === zone), zone);
    }
    assert.match(text, /9 running/);
    assert.match(draw({}, [], 24, { processes: servers(30) }).text, /dev0 [^]*↓ \d+ more/);
});

test("the todos go below the others, and without steps they are not there", () => {
    const ids = (tasks: Task[]) =>
        draw({}, tasks).zones.map(({ id }) => id).filter((id) => ["status", "changes", "tasks"].includes(id));
    assert.deepEqual(ids([]), ["status", "changes"]);
    assert.deepEqual(ids(steps(2, 0)), ["status", "changes", "tasks"]);
});

test("a session without messages is new, and a long one leaves room for its shortcut", () => {
    assert.match(draw({ session: "" }).text, /│ Session  New session +alt\+r │/);
    assert.match(draw({ session: "a".repeat(90) }).text, /│ Session  a+…  alt\+r │/);
});

test("the buttons fall on the session and on each change, and the titles are not clicked", () => {
    for (const height of [MIN_HEIGHT, 60]) {
        const { buttons, lines } = draw({}, steps(3, 1), height);
        const chunks = buttons.map(({ action, row, height }) => [
            action.kind === "change" ? action.option : action.kind,
            lines.slice(row, row + height).join("\n"),
        ]);
        const de = new Map(chunks as [string, string][]);
        assert.match(de.get("sessions")!, /Session[^]*Fix the/);
        assert.match(de.get("/p/0.ts")!, /✦ 0\.ts/);
        assert.match(de.get("all")!, /ctrl\+r/);
        assert.ok(chunks.every(([, chunk]) => !chunk!.includes("■")));
    }
});

test("the chosen change is always in view and highlighted", () => {
    for (const { path, visible } of FILES) {
        const { raw } = draw({}, [], MIN_HEIGHT, { focus: { option: path } });
        assert.match(raw, new RegExp(`\\x1b\\[7m. ${visible}`));
    }
});

test("if not all the steps fit, shows those around the current one", () => {
    const { text } = draw({}, steps(30, 15), 26);
    assert.match(text, /◐ Paso 16\./);
    const before = Number(/↑ (\d+) more/.exec(text)![1]);
    const after = Number(/↓ (\d+) more/.exec(text)![1]);
    assert.equal(before + after + text.match(/Paso/g)!.length, 30);
    assert.match(draw({}, steps(30, 30), 26).text, /Paso 30\./);
});

test("with little height summarizes the status before the todos, and never goes over", () => {
    assert.doesNotMatch(draw({}, steps(2, 0), MIN_HEIGHT).text, /Plugins/);
    assert.match(draw({}, steps(2, 0), MIN_HEIGHT).text, /Paso 2\./);
    for (let height = 0; height < 60; height++) {
        draw({}, steps(12, 5), height);
    }
});

test("the rest narrows only once, even if some parts measure others", () => {
    const width = widthBeside(130, 130);
    assert.ok(width + WIDTH < 130);
    assert.equal(widthBeside(width, 130), width);
});

test("is only seen with room", () => {
    assert.equal(hasRoom(114, 21), true);
    assert.equal(hasRoom(113, 50), false);
    assert.equal(hasRoom(200, 15), false);
});
