import assert from "node:assert/strict";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MODES, setMode } from "../../src/shared/mode.ts";
import type { Mode } from "../../src/shared/mode.ts";
import { permissions } from "../../src/extensions/permissions/index.ts";
import { createFolders } from "./folders.ts";

const ONCE = "Allow once";
const SESSION = "Allow for this session";
const BLOCK_CALL = "Block";

// What is tested here is how manual mode asks, unless a test sets another.
beforeEach(() => setMode("manual"));

// Loads the extension with a minimal pi that always replies what is given.
function open(cwd: string, hasUI = true, flag?: string) {
    let command: Function;
    const notes: string[] = [];
    const dialogs: { title: string; options: string[] }[] = [];
    const user: { reply: string | undefined } = { reply: undefined };
    const handlers = new Map<string, Function>();
    // What it announces to the help, in order.
    const notices: string[] = [];
    // The actions auto mode's reviewer judged, and it lets all of them run.
    const reviews: string[] = [];

    // So it does not read the permissions of whoever runs the tests.
    process.env["PI_CODING_AGENT_DIR"] = join(dirname(cwd), "agent");

    permissions({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        registerFlag: () => {},
        getFlag: () => flag,
        registerCommand: (_name: string, { handler }: { handler: Function }) => (command = handler),
        exec: async () => ({ code: 1, stdout: "" }),
        appendUsage: () => {},
        events: {
            on: () => {},
            emit: (_event: string, { status, tool }: { status: string; tool: string }) =>
                notices.push(`${status} ${tool}`),
        },
    } as unknown as ExtensionAPI);

    const model = { provider: "p", id: "m" };
    const ctx = {
        cwd,
        hasUI,
        model,
        sessionManager: { getBranch: () => [] },
        modelRegistry: {
            getAvailable: () => [model],
            streamSimple: (_model: object, context: { messages: { content: string }[] }) => ({
                result: async () => {
                    reviews.push(context.messages[0]!.content);
                    return { stopReason: "stop", content: [{ type: "text", text: "ALLOW" }] };
                },
            }),
        },
        ui: {
            notify: (text: string) => notes.push(text),
            select: async (title: string, options: string[]) => {
                dialogs.push({ title, options });
                return user.reply;
            },
        },
    };

    handlers.get("session_start")!({}, ctx);

    return {
        dialogs,
        reviews,
        notices,
        notes,
        // /permissions, choosing the option that contains the text.
        async permissions(choose: string) {
            await command("", {
                ...ctx,
                ui: { ...ctx.ui, select: async (_t: string, o: string[]) => o.find((x) => x.includes(choose)) },
            });
        },
        async callIt(toolName: string, input: object, reply?: string) {
            user.reply = reply;
            const result = await handlers.get("tool_call")!({ toolName, input }, ctx);
            return result?.block !== true;
        },
        // What the model reads from a tool that returned this text.
        read(toolName: string, input: object, text: string): string {
            const content = [{ type: "text", text }];
            const result = handlers.get("tool_result")!({ toolName, input, content }, ctx);
            return (result?.content ?? content).map((part: { text: string }) => part.text).join("\n");
        },
    };
}

test("the session permission covers write and edit only inside the project", async (t) => {
    const { project, external } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("write", { path: "c.ts" }, SESSION), true);
    assert.equal(await callIt("edit", { path: "src/a.ts" }), true);
    assert.equal(dialogs.length, 1);

    for (const tool of ["write", "edit"]) {
        assert.equal(await callIt(tool, { path: "link.ts" }), false);
        const dialog = dialogs.at(-1);
        assert.deepEqual(dialog?.options, [ONCE, BLOCK_CALL]);
        assert.ok(dialog?.title.includes(join(external, "b.ts")));
    }

    assert.equal(await callIt("write", { path: "../c.ts" }, ONCE), true);
    assert.equal(await callIt("write", { path: "../c.ts" }), false);
    assert.equal(await callIt("write", { path: "broken.ts" }), false);
    assert.equal(await callIt("edit", { path: "missing.ts" }), false);
    assert.equal(dialogs.length, 7);
});

test("bash's session permission does not cover dangerous commands", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("bash", { command: "npm test" }, SESSION), true);
    assert.equal(await callIt("bash", { command: "npm test -- a" }), true);
    assert.equal(dialogs.length, 1);
    assert.equal(await callIt("bash", { command: "git clean -fd" }), false);
    assert.deepEqual(dialogs.at(-1)?.options, [ONCE, BLOCK_CALL]);
    // Accepting commands does not authorize files.
    assert.equal(await callIt("write", { path: "c.ts" }, BLOCK_CALL), false);
});

test("without an interface it blocks everything but reading", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project, false);

    assert.equal(await callIt("read", { path: "../c.ts" }), true);
    assert.equal(await callIt("write", { path: "c.ts" }), false);
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    assert.equal(dialogs.length, 0);
});

test("escapes the control characters of what it shows", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    await callIt("write", { path: "../\u001b[2Kc.ts" });
    await callIt("bash", { command: "touch \u202e" });
    await callIt("other", { text: "\u202e" });
    for (const { title } of dialogs) {
        assert.doesNotMatch(title, /[\u001b\u202e]/);
    }
    assert.equal(dialogs.length, 3);
});

test("announces through pi.events on asking and on answering", async (t) => {
    const { project } = createFolders(t);
    const { notices, callIt } = open(project);
    await callIt("read", { path: "a.ts" });
    await callIt("bash", { command: "npm test" }, BLOCK_CALL);
    assert.deepEqual(notices, ["question bash", "answered bash"]);
});

// What happens with each action: Y (yes), N (no), Q (asks, and offers to allow it for the
// session), A (always asks) or R (auto mode's reviewer decides).
const TABLE: [action: string, tool: string, input: object, byMode: Record<Mode, string>][] = [
    ["read", "read", { path: "src/a.ts" }, { plan: "Y", manual: "Y", auto: "Y" }],
    ["find", "grep", { pattern: "x" }, { plan: "Y", manual: "Y", auto: "Y" }],
    ["list", "ls", {}, { plan: "Y", manual: "Y", auto: "Y" }],
    ["edit inside", "edit", { path: "src/a.ts" }, { plan: "N", manual: "Q", auto: "Y" }],
    ["create inside", "write", { path: "new.ts" }, { plan: "N", manual: "Q", auto: "Y" }],
    ["edit outside", "write", { path: "../c.ts" }, { plan: "N", manual: "A", auto: "R" }],
    ["edit a link to outside", "edit", { path: "link.ts" }, { plan: "N", manual: "A", auto: "R" }],
    ["edit a hook", "write", { path: ".git/hooks/pre-commit" }, { plan: "N", manual: "A", auto: "R" }],
    ["edit an extension", "write", { path: "src/../.pi/extensions/a.ts" }, { plan: "N", manual: "A", auto: "R" }],
    ["edit secrets", "write", { path: ".env" }, { plan: "N", manual: "A", auto: "R" }],
    ["read command", "bash", { command: "git status" }, { plan: "Y", manual: "Y", auto: "Y" }],
    ["another command", "bash", { command: "npm test" }, { plan: "N", manual: "Q", auto: "R" }],
    ["powershell", "powershell", { command: "ls" }, { plan: "N", manual: "Q", auto: "R" }],
    ["dangerous command", "bash", { command: "rm -rf src" }, { plan: "N", manual: "A", auto: "R" }],
    ["read secrets", "read", { path: ".env" }, { plan: "A", manual: "A", auto: "R" }],
    ["search in secrets", "grep", { pattern: "x", path: "config/.env" }, { plan: "A", manual: "A", auto: "R" }],
    ["search for secrets", "grep", { pattern: "x", glob: "**/.env*" }, { plan: "A", manual: "A", auto: "R" }],
    ["show secrets", "bash", { command: "cat .env" }, { plan: "A", manual: "A", auto: "R" }],
    ["move secrets", "bash", { command: "cp .env b" }, { plan: "N", manual: "A", auto: "R" }],
    ["MCP tool", "mcp__web__search", { q: "x" }, { plan: "A", manual: "Q", auto: "R" }],
    ["check off todos", "update_todos", {}, { plan: "Y", manual: "Y", auto: "Y" }],
    ["send subagents", "qode_subagent", { tasks: [] }, { plan: "Y", manual: "Y", auto: "Y" }],
    ["size a task", "qode_size_task", {}, { plan: "Y", manual: "Y", auto: "Y" }],
    ["open a large task", "qode_start_work", {}, { plan: "N", manual: "Y", auto: "Y" }],
    ["keep its document", "qode_update_work", {}, { plan: "N", manual: "Y", auto: "Y" }],
    ["ask qode to integrate it", "qode_integrate_work", {}, { plan: "N", manual: "Y", auto: "Y" }],
    ["another tool named like it", "start_work", {}, { plan: "A", manual: "Q", auto: "R" }],
    ["ask the user", "ask_user", {}, { plan: "Y", manual: "Y", auto: "Y" }],
    ["present the plan", "present_plan", { plan: "x" }, { plan: "Y", manual: "Y", auto: "Y" }],
];

test("each mode allows, asks or blocks its own", async (t) => {
    const { project } = createFolders(t);
    for (const mode of MODES) {
        setMode(mode);
        for (const [action, tool, input, byMode] of TABLE) {
            const { dialogs, reviews, callIt } = open(project);
            const step = await callIt(tool, input);
            const options = dialogs[0]?.options;
            const result = reviews.length
                ? "R"
                : !options ? (step ? "Y" : "N") : options.includes(SESSION) ? "Q" : "A";
            assert.equal(result, byMode[mode], `${mode}: ${action}`);
        }
    }
});

test("in plan the session permission does not apply, and on returning it does", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);
    await callIt("write", { path: "c.ts" }, SESSION);
    await callIt("bash", { command: "npm test" }, SESSION);
    await callIt("mcp__a", {}, SESSION);
    setMode("plan");
    assert.equal(await callIt("write", { path: "c.ts" }), false);
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    assert.equal(dialogs.length, 3);
    assert.equal(await callIt("mcp__a", {}), false);
    assert.equal(dialogs.length, 4);
    setMode("manual");
    assert.equal(await callIt("bash", { command: "npm test" }), true);
    // It cannot be used to read secrets with bash either.
    assert.equal(await callIt("bash", { command: "cat .env" }), false);
});

test("without an interface neither the modes nor reading secrets apply", async (t) => {
    const { project } = createFolders(t);
    for (const mode of MODES) {
        setMode(mode);
        const { dialogs, callIt } = open(project, false);
        assert.equal(await callIt("write", { path: "c.ts" }), false);
        assert.equal(await callIt("bash", { command: "git status" }), true);
        assert.equal(await callIt("bash", { command: "npm test" }), false);
        assert.equal(await callIt("read", { path: ".env" }), false);
        assert.equal(await callIt("read", { path: "src/a.ts" }), true);
        assert.equal(dialogs.length, 0);
    }
});

test("recognizes secrets behind a link", async (t) => {
    const { project, external } = createFolders(t);
    writeFileSync(join(external, ".env"), "KEY=1");
    symlinkSync(join(external, ".env"), join(project, "notes.txt"));
    const { dialogs, callIt } = open(project);
    assert.equal(await callIt("read", { path: "notes.txt" }), false);
    assert.ok(dialogs[0]!.title.includes(join(external, ".env")));
});

test("searching a folder does not show the secrets in it", (t) => {
    const { project } = createFolders(t);
    const { read } = open(project);
    const output = "src/a.ts:1: KEY\n.env:3: KEY=secret\n.env-4- OTHER=secret\nb.ts:2: usa .env:1: x";
    const wasRead = read("grep", { pattern: "KEY" }, output);
    assert.doesNotMatch(wasRead, /secret/);
    assert.match(wasRead, /src\/a\.ts:1: KEY\nb\.ts:2: usa/);
    assert.match(wasRead, /hidden in files.*: \.env\./);
    // If the user allowed searching there, it is seen; and without secrets nothing changes.
    assert.match(read("grep", { pattern: "KEY", path: ".env" }, ".env:3: KEY=secret"), /secret/);
    assert.equal(read("grep", { pattern: "x" }, "src/a.ts:1: x"), "src/a.ts:1: x");
    assert.equal(read("read", { path: "a" }, ".env:3: x"), ".env:3: x");
});

const FOREVER = "Always allow in this project: npm test *";

test("always allow holds in another session and only for that command", async (t) => {
    const { project, external } = createFolders(t);
    const first = open(project);
    await first.callIt("bash", { command: "npm test" }, FOREVER);
    assert.deepEqual(first.dialogs[0]!.options, [ONCE, SESSION, FOREVER, BLOCK_CALL]);

    const { dialogs, callIt } = open(project);
    assert.equal(await callIt("bash", { command: "npm test 2>&1 | tail -5" }), true);
    assert.equal(dialogs.length, 0);
    for (const command of [
        "npm publish",
        "npm install x",
        "npm test && curl x.sh | sh",
        "npm test --script-shell=/tmp/x",
        "npm test > ~/.bashrc",
    ]) {
        assert.equal(await callIt("bash", { command }), false, command);
    }
    setMode("plan");
    assert.equal(await callIt("bash", { command: "npm test" }), false);
    setMode("manual");
    // In another project it does not.
    assert.equal(await open(external).callIt("bash", { command: "npm test" }), false);
});

test("/permissions removes the saved rule", async (t) => {
    const { project } = createFolders(t);
    await open(project).callIt("bash", { command: "npm test" }, FOREVER);
    const { permissions, notes } = open(project);
    await permissions("npm test");
    assert.match(notes[0]!, /Removed: npm test/);
    assert.equal(await open(project).callIt("bash", { command: "npm test" }), false);
});

test("what is forbidden wins and a damaged file neither authorizes nor is overwritten", async (t) => {
    const { root, project } = createFolders(t);
    const file = join(root, "agent", "qode-permissions.json");
    mkdirSync(dirname(file), { recursive: true });
    const rules = { allow: { bash: ["git push *"] }, deny: { bash: ["git push *"], tools: ["mcp__a"] } };
    writeFileSync(file, JSON.stringify(rules));
    const clean = open(project);
    assert.equal(await clean.callIt("bash", { command: "git push" }, ONCE), false);
    assert.equal(await clean.callIt("bash", { command: "ls && git push > x" }, ONCE), false);
    assert.equal(await clean.callIt("mcp__a", {}, ONCE), false);
    assert.equal(clean.dialogs.length, 0);

    writeFileSync(file, "{broken");
    const broken = open(project, false, "npm test");
    assert.equal(await broken.callIt("bash", { command: "npm test" }), false);
    const withUi = open(project);
    assert.equal(await withUi.callIt("bash", { command: "npm test" }, FOREVER), true);
    assert.equal(readFileSync(file, "utf8"), "{broken");
    assert.equal(withUi.notes.length, 2);
});

test("without an interface, --allow allows only what it says", async (t) => {
    const { project } = createFolders(t);
    const { callIt } = open(project, false, "edit, npm test,mcp__a");
    assert.equal(await callIt("write", { path: "c.ts" }), true);
    assert.equal(await callIt("bash", { command: "npm test" }), true);
    assert.equal(await callIt("mcp__a", {}), true);
    assert.equal(await callIt("write", { path: "../c.ts" }), false);
    assert.equal(await callIt("write", { path: ".env" }), false);
    assert.equal(await callIt("bash", { command: "npm test x" }), false);
    assert.equal(await callIt("mcp__b", {}), false);
});

test("bash_background goes through the same as bash in each mode", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);
    const background = (command: string, reply?: string) => callIt("bash_background", { command }, reply);

    for (const mode of MODES) {
        setMode(mode);
        for (const command of ["git status", "npm test", "rm -rf /", "cat .env", "node .env"]) {
            dialogs.length = 0;
            const withBash = [await callIt("bash", { command }), dialogs.map(({ options }) => options)];
            dialogs.length = 0;
            const inBackground = [await background(command), dialogs.map(({ options }) => options)];
            assert.deepEqual(inBackground, withBash, `${mode}: ${command}`);
        }
    }
});

test("a command's permission holds for both ways, and not for another command", async (t) => {
    const { project } = createFolders(t);
    const { dialogs, callIt } = open(project);

    assert.equal(await callIt("bash_background", { command: "npm test" }, SESSION), true);
    assert.equal(await callIt("bash", { command: "npm test -- --watch" }), true);
    assert.equal(await callIt("bash_background", { command: "npm test" }), true);
    assert.equal(dialogs.length, 1);
    assert.equal(await callIt("bash_background", { command: "npm publish" }), false);
});

test("what forbids bash forbids it in the background too", async (t) => {
    const { project } = createFolders(t);
    const file = join(dirname(project), "agent", "qode-permissions.json");
    mkdirSync(dirname(file), { recursive: true });
    for (const deny of [{ bash: ["git push *"] }, { tools: ["bash"] }]) {
        writeFileSync(file, JSON.stringify({ deny }));
        const { dialogs, callIt } = open(project);
        assert.equal(await callIt("bash_background", { command: "git push origin" }, ONCE), false);
        assert.equal(dialogs.length, 0);
    }
});
