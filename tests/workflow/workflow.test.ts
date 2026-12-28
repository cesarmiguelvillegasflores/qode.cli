import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { workflow } from "../../src/extensions/workflow/index.ts";
import { SKILLS_FOLDER, readRules } from "../../src/extensions/workflow/methodology.ts";
import { PLAN_MODE_EVENT, PLAN_TOOL, currentMode, setMode } from "../../src/shared/mode.ts";
import type { Mode } from "../../src/shared/mode.ts";
import { createRepository, execute } from "../shared/repository.ts";
import { WORK_MESSAGE } from "../../src/shared/work.ts";

afterEach(() => setMode("auto"));

// Loads the extension with a minimal pi and the settings in a separate folder.
function open(t: TestContext) {
    const folder = mkdtempSync(join(tmpdir(), "qode-workflow-"));
    const previous = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = folder;
    t.after(() => {
        if (previous === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = previous;
        rmSync(folder, { recursive: true, force: true });
    });

    const handlers = new Map<string, Function>();
    const commands = new Map<string, Function>();
    const tools = new Map<string, any>();
    let active = ["read", "write", "bash"];
    const notes: string[] = [];
    const sent: string[] = [];
    workflow({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        registerCommand: (name: string, { handler }: { handler: Function }) => commands.set(name, handler),
        registerTool: (tool: { name: string }) => tools.set(tool.name, tool),
        exec: execute,
        registerMessageRenderer: () => {},
        sendUserMessage: (text: string) => sent.push(text),
        getActiveTools: () => active,
        setActiveTools: (names: string[]) => (active = names),
        // As the modes extension answers it.
        events: { on: () => {}, emit: (event: string) => event === PLAN_MODE_EVENT && setMode("plan") },
    } as unknown as ExtensionAPI);

    const run = (args: string, reply?: (options: string[]) => string | undefined) =>
        commands.get("qode:workflow")!(args, {
            ui: {
                notify: (text: string) => notes.push(text),
                select: async (_title: string, options: string[]) => reply?.(options),
            },
        });
    const rules = () => {
        const sections: Record<string, string> = {};
        handlers.get("before_agent_start")!({ systemPromptOptions: { sections } });
        return sections["workflow"];
    };
    const own = () => {
        const sections: Record<string, string> = {};
        handlers.get("before_agent_start")!({ systemPromptOptions: { sections } });
        return { order: Object.keys(sections), rules: sections["user-rules"] };
    };
    const skills = () => handlers.get("resources_discover")!({}) as { skillPaths: string[] } | undefined;
    return { folder, handlers, tools, active: () => active, execute: run, rules, own, skills, notes, sent };
}

test("the rules go in the prompt and the skills are offered, unless turned off", async (t) => {
    const { folder, execute: run, rules, skills } = open(t);

    assert.ok(rules()!.startsWith(readRules()));
    assert.deepEqual(skills(), { skillPaths: [SKILLS_FOLDER] });

    await run("off");
    assert.equal(rules(), undefined);
    assert.equal(skills(), undefined);
    assert.equal(JSON.parse(readFileSync(join(folder, "qode.json"), "utf8")).workflow, false);

    await run("", (options) => options[0]);
    assert.ok(rules()!.startsWith(readRules()));
});

test("the user's own rules go after the workflow, from the next request and also with it off", async (t) => {
    const { folder, execute: run, own } = open(t);
    assert.equal(own().rules, undefined);

    writeFileSync(join(folder, "qode-rules.md"), "<!-- help -->\nSiempre comenta en español.\n");
    assert.deepEqual(own().order, ["workflow", "user-rules"]);
    assert.match(own().rules!, /take precedence over qode's workflow[^]*\n\nSiempre comenta en español\.$/);
    assert.doesNotMatch(own().rules!, /help/);

    await run("off");
    assert.deepEqual(own().order, ["user-rules"]);
});

test("closing the menu or typing something else changes nothing", async (t) => {
    const { execute: run, rules, notes } = open(t);
    await run("", () => undefined);
    await run("maybe");
    assert.ok(rules()!.startsWith(readRules()));
    assert.equal(notes.length, 1);
});

test("a damaged setting is not overwritten", async (t) => {
    const { folder, execute: run, notes } = open(t);
    writeFileSync(join(folder, "qode.json"), "{broken");
    await run("off");
    assert.equal(readFileSync(join(folder, "qode.json"), "utf8"), "{broken");
    assert.match(notes[0]!, /could not be saved/);
});

test("while the conversation moves to a worktree, every other call is blocked", async (t) => {
    const { handlers, tools } = open(t);
    const { folder, git } = createRepository(t);
    git("commit", "-qm", "x", "--allow-empty");
    const call = () => handlers.get("tool_call")!({ toolName: "write", input: {} });
    assert.equal(call(), undefined);

    await tools.get("qode_start_work").execute(
        "1",
        { name: "a", title: "A", objective: "o", requirements: ["r"], tasks: ["t"] },
        undefined,
        undefined,
        {
            cwd: folder,
            hasUI: true,
            sessionManager: { getSessionFile: () => "session.jsonl" },
            ui: { select: async (_title: string, options: string[]) => options[0] },
        },
    );
    assert.equal(call().block, true);
});

test("what the user asked to integrate is done when the turn ends, and nothing else runs meanwhile", async (t) => {
    const { handlers, tools, sent } = open(t);
    const { folder, git } = createRepository(t);
    git("symbolic-ref", "HEAD", "refs/heads/main");
    git("commit", "-qm", "x", "--allow-empty");
    git("branch", "dev");

    await tools.get("qode_integrate_work").execute("1", { release: true }, undefined, undefined, { cwd: folder, hasUI: true });
    assert.equal(handlers.get("tool_call")!({ toolName: "bash", input: { command: "git merge dev" } }).block, true);
    handlers.get("agent_settled")!();
    assert.deepEqual(sent, ["/qode:work release:"]);
    assert.equal(handlers.get("tool_call")!({ toolName: "read", input: {} }), undefined);
});

// A conversation with an interface, as pi starts it.
function converse(t: TestContext) {
    const opened = open(t);
    const { handlers, tools } = opened;
    handlers.get("session_start")!({ reason: "new" }, { hasUI: true, mode: "rpc", sessionManager: { getBranch: () => [] } });
    const ask = () => handlers.get("message_start")!({ message: { role: "user" } });
    const call = (toolName: string, input: object = {}) => handlers.get("tool_call")!({ toolName, input })?.reason as string | undefined;
    const size = (answers: object) =>
        tools.get("qode_size_task").execute("1", {
            new_feature: false,
            across_project: false,
            several_parts: false,
            can_be_lost: false,
            reason: "why",
            detail: "more",
            ...answers,
        });
    return { ...opened, ask, call, size };
}

test("each request is sized before it changes anything", async (t) => {
    const { active, ask, call, size } = converse(t);
    assert.ok(active().includes("qode_size_task") && active().includes("qode_start_work"));
    ask();
    assert.match(call("write")!, /size this request/);
    assert.match(call("bash", { command: "npm run build" })!, /size this request/);
    assert.equal(call("bash", { command: "git status" }), undefined);

    assert.deepEqual((await size({})).details, { size: "small", reasons: [], reason: "why", detail: "more" });
    assert.equal(call("write"), undefined);
    ask();
    assert.match(call("edit")!, /size this request/);

    assert.deepEqual((await size({ new_feature: true })).details, { size: "large", reasons: ["new_feature"], reason: "why", detail: "more" });
    // Leaving plan mode by hand opens nothing: the document is still needed.
    setMode("auto");
    assert.match(call("write")!, /qode_start_work/);
});

// What pi tells the extensions after the user approves a plan.
const approve = (handlers: Map<string, Function>, plan: string, steps: string[], mode: Mode = "auto") => {
    setMode(mode);
    return handlers.get("tool_result")!({
        toolName: PLAN_TOOL,
        input: { plan, steps },
        details: { approved: mode, steps },
        content: [{ type: "text", text: "approved" }],
        isError: false,
    }) as { content: { text: string }[] } | undefined;
};

test("a large task goes to plan mode, from auto and from manual, and a small one does not", async (t) => {
    const { ask, size } = converse(t);
    for (const mode of ["auto", "manual"] as const) {
        setMode(mode);
        ask();
        await size({});
        assert.equal(currentMode(), mode);
        const { content } = await size({ new_feature: true });
        assert.equal(currentMode(), "plan");
        assert.match(content[0].text, /plan mode[^]*present_plan/);
    }
});

test("sizing again cannot lower a large request, only the user's next message can", async (t) => {
    const { ask, call, size } = converse(t);
    ask();
    await size({ new_feature: true });
    setMode("auto");
    const again = await size({});
    assert.match(again.content[0].text, /already sized as large/);
    assert.match(call("write")!, /qode_start_work/);
    ask();
    await size({});
    assert.equal(call("write"), undefined);
});

test("with a plan already approved it does not go back to plan mode until the turn ends", async (t) => {
    const { handlers, ask, size } = converse(t);
    ask();
    await size({ new_feature: true });
    const changed = approve(handlers, "Plan", ["a"]);
    assert.match(changed!.content.at(-1)!.text, /qode_start_work/);
    const { content } = await size({ new_feature: true });
    assert.equal(currentMode(), "auto");
    assert.match(content[0].text, /approved[^]*qode_start_work/);

    handlers.get("agent_settled")!({});
    ask();
    await size({ new_feature: true });
    assert.equal(currentMode(), "plan");
});

test("with a work half done it does not go to plan mode", async (t) => {
    const { handlers, ask, size } = converse(t);
    handlers.get("message_start")!({
        message: { role: "custom", customType: "qode-work", details: { name: "a", tasks: [{ title: "t", status: "pending" }] } },
    });
    ask();
    const { content } = await size({ new_feature: true });
    assert.equal(currentMode(), "auto");
    assert.match(content[0].text, /qode_update_work/);
});

test("the approved plan and its steps are the document of the work", async (t) => {
    const { handlers, tools, ask, size } = converse(t);
    const { folder } = createRepository(t);
    ask();
    await size({ new_feature: true });
    approve(handlers, "## Scope\n\nOnly the export.", ["Add the button", "Check it"]);
    await tools.get("qode_start_work").execute(
        "1",
        { name: "csv", title: "CSV", objective: "o", requirements: ["r"], tasks: ["something else"], worktree: false },
        undefined,
        undefined,
        { cwd: folder, hasUI: true, sessionManager: { getSessionFile: () => undefined }, ui: { select: async (_t: string, options: string[]) => options[0] } },
    );
    const text = readFileSync(join(folder, "odd", "tasks", "csv.md"), "utf8");
    assert.match(text, /## Plan\n\n### Scope\n\nOnly the export\.\n\n## Specs/);
    assert.match(text, /- \[ \] T1 — Add the button\n- \[ \] T2 — Check it\n\n/);
    assert.doesNotMatch(text, /something else/);
});

test("without the workflow nothing is refused", async (t) => {
    const { active, execute: run, ask, call } = converse(t);
    await run("off");
    ask();
    assert.ok(!active().includes("qode_size_task"));
    assert.equal(call("write"), undefined);
});

test("the rules are short: they go in every request", () => {
    assert.ok(readRules().split(/\s+/).length <= 750);
});

test("each skill has its folder's name and a description", () => {
    const folders = readdirSync(SKILLS_FOLDER);
    assert.ok(folders.length > 0);
    for (const folder of folders) {
        const [, header = ""] = readFileSync(join(SKILLS_FOLDER, folder, "SKILL.md"), "utf8").split("---\n");
        assert.match(header, new RegExp(`^name: ${folder}$`, "m"));
        assert.match(header, /^description: \S/m);
    }
});

test("the rules name the skills that exist", () => {
    const skills = readdirSync(SKILLS_FOLDER);
    for (const [, name] of readRules().matchAll(/\b(qode-[a-z-]+) skill/g)) {
        assert.ok(skills.includes(name!), name);
    }
});

test("when the last task of a work is done, what to do with its branch is offered once", (t) => {
    const { handlers, sent } = converse(t);
    const resume = (status: string) =>
        handlers.get("message_start")!({
            message: { role: "custom", customType: WORK_MESSAGE, details: { name: "cart", tasks: [{ title: "a", status }] } },
        });
    resume("pending");
    handlers.get("agent_settled")!({});
    assert.deepEqual(sent, []);

    resume("completed");
    handlers.get("agent_settled")!({});
    handlers.get("agent_settled")!({});
    assert.deepEqual(sent, ["/qode:work finish cart"]);
});
