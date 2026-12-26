import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { workflow } from "../../src/extensions/workflow/index.ts";
import { SKILLS_FOLDER, readRules } from "../../src/extensions/workflow/methodology.ts";
import { createRepository, execute } from "../shared/repository.ts";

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
    const notes: string[] = [];
    workflow({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        registerCommand: (name: string, { handler }: { handler: Function }) => commands.set(name, handler),
        registerTool: (tool: { name: string }) => tools.set(tool.name, tool),
        exec: execute,
        registerMessageRenderer: () => {},
        getActiveTools: () => [],
        setActiveTools: () => {},
        events: { on: () => {}, emit: () => {} },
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
    const skills = () => handlers.get("resources_discover")!({}) as { skillPaths: string[] } | undefined;
    return { folder, handlers, tools, execute: run, rules, skills, notes };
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
    t.after(() => rmSync(`${folder}-worktrees`, { recursive: true, force: true }));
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

test("the rules are short: they go in every request", () => {
    assert.ok(readRules().split(/\s+/).length <= 600);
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
