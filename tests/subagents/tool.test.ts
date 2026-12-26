import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { AGENTS_FOLDER, loadDefinitions } from "../../src/extensions/subagents/definitions.ts";
import { newRun } from "../../src/extensions/subagents/run.ts";
import { createRelay, subagentTool } from "../../src/extensions/subagents/tool.ts";
import { setLanguage } from "../../src/shared/language.ts";

afterEach(() => setLanguage("en"));

test("the explorer only has tools to read", () => {
    const [explorer, ...others] = loadDefinitions(AGENTS_FOLDER);
    assert.deepEqual(others, []);
    assert.equal(explorer!.name, "explorer");
    assert.deepEqual(explorer!.tools, ["read", "grep", "find", "ls", "bash"]);
    assert.ok(explorer!.prompt.length > 0 && explorer!.description.length > 0);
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
    assert.deepEqual(result.details!.runs.map((run) => run.status), ["done", "done"]);

    await assert.rejects(
        tool.execute("2", { tasks: [{ agent: "writer", title: "x", task: "x" }] }, undefined, undefined, { ui: {} } as never),
        /no subagent "writer"/,
    );
});
