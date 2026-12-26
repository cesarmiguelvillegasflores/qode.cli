import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AGENTS_FOLDER, loadDefinitions } from "../../src/extensions/subagents/definitions.ts";
import { reviewMessage } from "../../src/extensions/subagents/review.ts";
import { newRun } from "../../src/extensions/subagents/run.ts";
import { createRelay, subagentTool } from "../../src/extensions/subagents/tool.ts";
import { setLanguage } from "../../src/shared/language.ts";
import { setMode } from "../../src/shared/mode.ts";
import type { Run } from "../../src/shared/subagents.ts";

afterEach(() => setLanguage("en"));

test("each kind has the tools and the access of its work", () => {
    const definitions = loadDefinitions(AGENTS_FOLDER);
    const access = Object.fromEntries(definitions.map((d) => [d.name, d.access]));
    assert.deepEqual(access, {
        explorer: "read",
        "review-readability": "read",
        "review-reliability": "read",
        "review-resilience": "read",
        "review-risk": "read",
        verifier: "check",
        writer: "write",
    });
    for (const { name, tools, prompt, description, access } of definitions) {
        assert.ok(prompt.length > 0 && description.length > 0, name);
        assert.equal(tools.includes("edit") || tools.includes("write"), access === "write", name);
        assert.equal(tools.includes("bash"), access !== "write", name);
    }
});

test("questions are asked one at a time and say who asks", async () => {
    setLanguage("es");
    const open: ((answer: string) => void)[] = [];
    const titles: string[] = [];
    const ui = {
        select: (title: string) => {
            titles.push(title);
            return new Promise<string>((done) => open.push(done));
        },
    };
    const to = createRelay(ui as never);
    const first = to(() => "Explorador 1").select("A", []);
    const second = to(() => "Explorador 2").select("B", []);
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(titles, ["Explorador 1 pregunta:\n\nA"]);
    open[0]!("yes");
    assert.equal(await first, "yes");
    await new Promise((done) => setImmediate(done));
    assert.equal(titles[1], "Explorador 2 pregunta:\n\nB");
    open[1]!("no");
    assert.equal(await second, "no");
});

test("each task goes to its own subagent and the reports come back in order", async () => {
    const asked: string[] = [];
    let number = 0;
    const tool = subagentTool({
        definitions: loadDefinitions(),
        toolsFor: () => ["read"],
        create: async () => ({
            subscribe: () => () => {},
            prompt: async (task) => asked.push(task),
            abort: async () => {},
            dispose: () => {},
            getLastAssistantText: () => `Report ${asked.length}`,
        }),
        runs: {
            add: (agent, title) => newRun(agent, ++number, title),
            attach: () => {},
            changed: () => {},
            finish: () => {},
        },
        onUsage: () => {},
        now: () => 0,
    });
    const tasks = [
        { agent: "explorer", title: "one", task: "first" },
        { agent: "explorer", title: "two", task: "second" },
    ];
    const result = await tool.execute("1", { tasks }, undefined, undefined, { ui: {} } as never);
    assert.deepEqual(asked, ["first", "second"]);
    assert.match((result.content[0] as { text: string }).text, /## explorer 1: one\n\nReport \d[^]*## explorer 2: two/);
    const { runs } = result.details as { runs: Run[] };
    assert.deepEqual(runs.map((run) => run.status), ["done", "done"]);

    await assert.rejects(
        tool.execute("2", { tasks: [{ agent: "painter", title: "x", task: "x" }] }, undefined, undefined, { ui: {} } as never),
        /no subagent "painter"/,
    );
});

test("a writer needs its own paths, and two cannot share one", async () => {
    const given: (string[] | undefined)[] = [];
    let asked = "";
    const tool = subagentTool({
        definitions: loadDefinitions(),
        toolsFor: (definition) => definition.tools,
        create: async (_definition, _tools, paths) => {
            given.push(paths);
            return {
                subscribe: () => () => {},
                prompt: async (task) => (asked = task),
                abort: async () => {},
                dispose: () => {},
                getLastAssistantText: () => "done",
            };
        },
        runs: { add: (agent, title) => newRun(agent, 1, title), attach: () => {}, changed: () => {}, finish: () => {} },
        onUsage: () => {},
        now: () => 0,
    });
    const send = (...paths: (string[] | undefined)[]) =>
        tool.execute(
            "1",
            { tasks: paths.map((each) => ({ agent: "writer", title: "x", task: "Do it", ...(each && { paths: each }) })) },
            undefined,
            undefined,
            { ui: {}, cwd: "/project" } as never,
        );
    await assert.rejects(send(undefined), /paths it may edit/);
    await assert.rejects(send([" "]), /paths it may edit/);
    await assert.rejects(send(["src"], ["./src/a.ts"]), /same file/);
    assert.deepEqual(given, []);
    await send(["src/a"], ["src/ab"]);
    assert.deepEqual(given, [["src/a"], ["src/ab"]]);
    assert.match(asked, /^Do it\n\nYou may edit only: src\/ab$/);
    setMode("plan");
    await assert.rejects(send(["src"]), /Plan mode/);
    setMode("manual");
});

test("a review asks for the four reviewers, about what the user named", () => {
    const { content, details } = reviewMessage("the last commit");
    for (const { name } of loadDefinitions().filter(({ name }) => name.startsWith("review-"))) {
        assert.ok(content.includes(`\`${name}\``), name);
    }
    assert.match(content, /The user asks to review: the last commit/);
    assert.deepEqual(details, { scope: "the last commit" });
    assert.doesNotMatch(reviewMessage("").content, /asks to review:|^---/);
});
