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
        cwd: join(homedir(), "project"),
        model: { id: "model-a", provider: "a", api: "a", reasoning: true },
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

// The consumption shown on the right with the simulated context.
const CONSUMPTION = String.raw` +ctx ■■■■■■■■ 6% ◇ \$0\.000 ◇ – tok/s $`;

// A repository on the main branch without changes.
const inMain: Git = async (args) =>
    args[0] === "branch" ? { code: 0, stdout: "main\n" } : { code: 128, stdout: "" };

test("anchors top left without taking the focus", () => {
    const { emitNotice, options } = open("tui", inMain);
    emitNotice("session_start");
    assert.deepEqual(options(), {
        overlay: true,
        overlayOptions: { anchor: "top-left", width: "100%", nonCapturing: true },
    });
});

test("shows the folder, the model and, when git responds, the branch", async () => {
    const { emitNotice, text, redrawn } = open("tui", inMain);
    emitNotice("session_start");
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]project · model-a · medium` + CONSUMPTION));

    await setTimeout(0);
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]project · main · model-a · medium` + CONSUMPTION));
    assert.ok(redrawn() > 0);
});

test("tells the welcome where each segment is, only when it changes", () => {
    const { emitNotice, text, notices } = open("tui", inMain);
    emitNotice("session_start");
    text();
    text();
    assert.equal(notices.length, 1);
    assert.deepEqual(notices[0], {
        origin: "bar",
        zones: [
            { id: "qode", row: 0, col: 1, width: 8, height: 1 },
            { id: "folder", row: 0, col: 12, width: 9, height: 1 },
            { id: "model", row: 0, col: 24, width: 7, height: 1 },
            { id: "reasoning", row: 0, col: 34, width: 6, height: 1 },
            { id: "context", row: 0, col: 65, width: 15, height: 1 },
            { id: "cost", row: 0, col: 83, width: 6, height: 1 },
            { id: "speed", row: 0, col: 92, width: 7, height: 1 },
        ],
    });
});

test("reflects the change of model and level", () => {
    const { ctx, emitNotice, changeLevel, text } = open("tui", inMain);
    emitNotice("session_start");

    changeLevel("high");
    emitNotice("thinking_level_select");
    assert.match(text() ?? "", new RegExp(String.raw`model-a · high` + CONSUMPTION));

    ctx.model = { id: "model-b", provider: "b", api: "b", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", new RegExp(String.raw`model-b` + CONSUMPTION));

    // Pi's filler model without a session signed in.
    ctx.model = { id: "unknown", provider: "unknown", api: "unknown", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /no model$/);
});

test("reads git again after using tools, without simultaneous reads", async () => {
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
    // The initial read and a single repeat for the three notices.
    assert.equal(readings, 2);
});

test("stops reading git on closing the session", async () => {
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

test("without git only the branch is missing", async () => {
    const { emitNotice, text } = open("tui", async () => {
        throw new Error("git does not exist");
    });
    emitNotice("session_start");
    await setTimeout(0);
    assert.match(text() ?? "", new RegExp(String.raw`^ qode\.cli · ~[\\/]project · model-a · medium` + CONSUMPTION));
});

test("does nothing outside the interface", () => {
    for (const mode of ["rpc", "json", "print"]) {
        const { emitNotice, text } = open(mode, inMain);
        emitNotice("session_start");
        emitNotice("tool_result");
        assert.equal(text(), undefined);
    }
});

test("shows the subscription usage that arrives in the headers", () => {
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

    // On changing provider, the previous one's usage no longer applies…
    ctx.model = { id: "model-b", provider: "b", api: "b", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /◇ \$0\.000 ◇ – tok\/s $/);

    // …but on returning to it the last thing known is shown.
    ctx.model = { id: "model-a2", provider: "a", api: "a", reasoning: false };
    emitNotice("model_select");
    assert.match(text() ?? "", /◇ 5h ■* ?10% ◇ 7d ■* ?40% $/);
});

test("on switching sessions shows the already known usage without waiting for a message", () => {
    const memory = createMemory();
    const previous = open("tui", inMain, memory);
    previous.emitNotice("session_start");
    previous.emitNotice("after_provider_response", {
        status: 200,
        headers: { "anthropic-ratelimit-unified-5h-utilization": "0.25" },
    });
    previous.emitNotice("session_shutdown");

    // Pi runs the extension again with /resume, /new, /fork and /reload.
    const newOne = open("tui", inMain, memory);
    newOne.emitNotice("session_start");
    assert.match(newOne.text() ?? "", /ctx ■+ 6% ◇ \$0\.000 ◇ – tok\/s ◇ 5h ■+ 25% $/);
});

test("on opening shows the usage another qode window saved", async () => {
    const folder = await mkdtemp(join(tmpdir(), "qode-bar-"));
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

test("shows the last reply's speed until the model changes", async () => {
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
