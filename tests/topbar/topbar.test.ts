import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { rgbColor } from "@earendil-works/pi-tui";
import { bar } from "../../src/extensions/topbar/index.ts";
import { createMemory } from "../../src/extensions/topbar/memory.ts";
import type { UsageMemory } from "../../src/extensions/topbar/memory.ts";

type Git = (args: string[]) => Promise<{ code: number; stdout: string }>;

function open(mode: string, git: Git, memory: UsageMemory = createMemory()) {
    const handlers = new Map<string, Function>();
    let overlay: { render(width: number): string[] } | undefined;
    let options: any;
    let redrawn = 0;
    let level = "medium";
    const notices: unknown[] = [];

    bar({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        exec: (_command: string, args: string[]) => git(args),
        getThinkingLevel: () => level,
        events: { on() {}, emit: (_event: string, data: unknown) => notices.push(data) },
    } as unknown as ExtensionAPI, memory);

    const ctx = {
        mode,
        cwd: join(homedir(), "proyecto"),
        model: { id: "modelo-a", provider: "a", api: "a", reasoning: true },
        getContextUsage: () => ({ tokens: 12_000, contextWindow: 200_000, percent: 6 }),
        sessionManager: { getEntries: () => [] },
        ui: {
            custom: (create: Function, givenOnes: unknown) => {
                options = givenOnes;
                overlay = create(
                    { requestRender: () => redrawn++ },
                    {
                        fg: (_color: string, text: string) => text,
                        style: (text: string) => text,
                        colors: { mdLink: rgbColor(0, 0, 255), warning: rgbColor(255, 255, 0), error: rgbColor(255, 0, 0) },
                    },
                );
                return new Promise(() => {});
            },
        },
    };

    return {
        ctx,
        emitNotice: (event: string, data: object = {}) => handlers.get(event)?.(data, ctx),
        changeLevel: (added: string) => (level = added),
        text: () => overlay?.render(100).join("\n"),
        options: () => options,
        redrawn: () => redrawn,
        notices,
    };
}

// El consumo que sale a la derecha con el contexto simulado.
const CONSUMPTION = String.raw` +ctx ■■■■■■■■ 6% ◇ \$0\.000 ◇ – tok/s $`;

// Un repositorio en la rama main sin cambios.
const inMain: Git = async (args) =>
    args[0] === "branch" ? { code: 0, stdout: "main\n" } : { code: 128, stdout: "" };

test("se ancla arriba a la izquierda sin quitar el foco", () => {
    const { emitNotice, options } = open("tui", inMain);
    emitNotice("session_start");
    assert.deepEqual(options(), {
        overlay: true,
        overlayOptions: { anchor: "top-left", width: "100%", nonCapturing: true },
    });
});

test("muestra la carpeta, el modelo y, cuando git responde, la rama", async () => {
    const { emitNotice, text, redrawn } = open("tui", inMain);
    emitNotice("session_start");
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · modelo-a · medium` + CONSUMPTION));

    await setTimeout(0);
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · main · modelo-a · medium` + CONSUMPTION));
    assert.ok(redrawn() > 0);
});

test("avisa a la bienvenida dónde queda cada segmento, solo cuando cambia", () => {
    const { emitNotice, text, notices } = open("tui", inMain);
    emitNotice("session_start");
    text();
    text();
    assert.equal(notices.length, 1);
    assert.deepEqual(notices[0], {
        origin: "bar",
        zones: [
            { id: "qode", row: 0, col: 1, width: 8, height: 1 },
            { id: "folder", row: 0, col: 12, width: 10, height: 1 },
            { id: "model", row: 0, col: 25, width: 8, height: 1 },
            { id: "reasoning", row: 0, col: 36, width: 6, height: 1 },
            { id: "context", row: 0, col: 65, width: 15, height: 1 },
            { id: "cost", row: 0, col: 83, width: 6, height: 1 },
            { id: "speed", row: 0, col: 92, width: 7, height: 1 },
        ],
    });
});

test("refleja el cambio de modelo y nivel", () => {
    const { ctx, emitNotice, changeLevel, text } = open("tui", inMain);
    emitNotice("session_start");

    changeLevel("high");
    emitNotice("thinking_level_select");
    assert.match(text() ?? "", new RegExp(String.raw`modelo-a · high` + CONSUMPTION));

    ctx.model = { id: "modelo-b", provider: "b", api: "b", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", new RegExp(String.raw`modelo-b` + CONSUMPTION));

    // El modelo de relleno de Pi sin sesión iniciada.
    ctx.model = { id: "unknown", provider: "unknown", api: "unknown", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /no model$/);
});

test("vuelve a leer git tras usar herramientas, sin lecturas simultáneas", async () => {
    let branch = "main";
    let inProgress = 0;
    let maximum = 0;
    let readings = 0;
    const git: Git = async (args) => {
        if (args[0] !== "branch") {
            return { code: 128, stdout: "" };
        }
        readings++;
        inProgress++;
        maximum = Math.max(maximum, inProgress);
        await setTimeout(5);
        inProgress--;
        return { code: 0, stdout: `${branch}\n` };
    };
    const { emitNotice, text } = open("tui", git);
    emitNotice("session_start");
    branch = "other";
    emitNotice("tool_result");
    emitNotice("agent_end");
    emitNotice("input");

    await setTimeout(50);
    assert.match(text() ?? "", / other · /);
    assert.equal(maximum, 1);
    // La lectura inicial y una sola repetición por los tres avisos.
    assert.equal(readings, 2);
});

test("deja de leer git al cerrar la sesión", async () => {
    let readings = 0;
    const { emitNotice } = open("tui", async () => {
        readings++;
        return { code: 128, stdout: "" };
    });
    emitNotice("session_start");
    await setTimeout(0);
    const before = readings;
    emitNotice("session_shutdown");
    emitNotice("tool_result");
    await setTimeout(0);
    assert.equal(readings, before);
});

test("sin git solo falta la rama", async () => {
    const { emitNotice, text } = open("tui", async () => {
        throw new Error("git no existe");
    });
    emitNotice("session_start");
    await setTimeout(0);
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]proyecto · modelo-a · medium` + CONSUMPTION));
});

test("no hace nada fuera de la interfaz", () => {
    for (const mode of ["rpc", "json", "print"]) {
        const { emitNotice, text } = open(mode, inMain);
        emitNotice("session_start");
        emitNotice("tool_result");
        assert.equal(text(), undefined);
    }
});

test("muestra el uso de la suscripción que llega en las cabeceras", () => {
    const { ctx, emitNotice, text } = open("tui", inMain);
    emitNotice("session_start");
    emitNotice("after_provider_response", {
        status: 200,
        headers: {
            "anthropic-ratelimit-unified-5h-utilization": "0.1",
            "anthropic-ratelimit-unified-7d-utilization": "0.4",
        },
    });
    assert.match(text() ?? "", /ctx 6% ◇ \$0\.000 ◇ – tok\/s ◇ 5h 10% ◇ 7d 40% $/);

    // Al cambiar de proveedor, el uso del anterior ya no vale…
    ctx.model = { id: "modelo-b", provider: "b", api: "b", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /◇ \$0\.000 ◇ – tok\/s $/);

    // …pero al volver a él se muestra lo último que se supo.
    ctx.model = { id: "modelo-a2", provider: "a", api: "a", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /◇ 5h ■* ?10% ◇ 7d ■* ?40% $/);
});

test("al cambiar de sesión muestra el uso ya conocido sin esperar un mensaje", () => {
    const memory = createMemory();
    const previous = open("tui", inMain, memory);
    previous.emitNotice("session_start");
    previous.emitNotice("after_provider_response", {
        status: 200,
        headers: { "anthropic-ratelimit-unified-5h-utilization": "0.25" },
    });
    previous.emitNotice("session_shutdown");

    // Pi vuelve a ejecutar la extensión con /resume, /new, /fork y /reload.
    const newOne = open("tui", inMain, memory);
    newOne.emitNotice("session_start");
    assert.match(newOne.text() ?? "", /ctx ■+ 6% ◇ \$0\.000 ◇ – tok\/s ◇ 5h ■+ 25% $/);
});

test("al abrir muestra el uso que guardó otra ventana de qode", async () => {
    const folder = await mkdtemp(join(tmpdir(), "qode-barra-"));
    try {
        const file = join(folder, "qode-usage.json");
        await createMemory(() => file).save("a", { windows: [{ name: "5h", percentage: 60 }] });

        const { emitNotice, text } = open("tui", inMain, createMemory(() => file));
        emitNotice("session_start");
        for (let i = 0; i < 50 && !/60%/.test(text() ?? ""); i++) {
            await setTimeout(5);
        }
        assert.match(text() ?? "", /◇ 5h ■* ?60% $/);
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
});

test("muestra la velocidad de la última respuesta hasta que cambia el modelo", async () => {
    const { emitNotice, text } = open("tui", inMain);
    emitNotice("session_start");
    const message = { role: "assistant", stopReason: "stop", usage: { output: 30, cost: { total: 0 } } };
    emitNotice("message_start", { message });
    emitNotice("message_update", { message });
    await setTimeout(300);
    emitNotice("message_end", { message });
    assert.match(text() ?? "", /◇ \d+ tok\/s/);
    emitNotice("model_select");
    assert.match(text() ?? "", /– tok\/s/);
    emitNotice("session_shutdown");
});
