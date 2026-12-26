import assert from "node:assert/strict";
import { mkdirSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { setMode } from "../../src/shared/mode.ts";
import type { Access } from "../../src/shared/subagents.ts";
import { createPermissions } from "../../src/extensions/permissions/index.ts";
import { createFolders } from "./folders.ts";

// What is tested here is how manual mode asks, unless a test sets another.
beforeEach(() => setMode("manual"));

// The session's permissions and those they give a subagent, with the same answers.
function open(t: TestContext) {
    const { project } = createFolders(t);
    process.env["PI_CODING_AGENT_DIR"] = join(dirname(project), "agent");
    const permissions = createPermissions();
    const dialogs: string[] = [];
    const announced: string[] = [];
    const user: { reply: string | undefined } = { reply: undefined };
    const ctx = {
        cwd: project,
        hasUI: true,
        ui: {
            notify: () => {},
            select: async (title: string) => {
                dialogs.push(title);
                return user.reply;
            },
        },
    };

    function load(extension: (pi: ExtensionAPI) => unknown) {
        const handlers = new Map<string, Function>();
        extension({
            on: (event: string, fn: Function) => handlers.set(event, fn),
            registerFlag: () => {},
            getFlag: () => undefined,
            registerCommand: () => {},
            events: { on: () => {}, emit: () => {} },
        } as unknown as ExtensionAPI);
        handlers.get("session_start")?.({}, ctx);
        return async (toolName: string, input: object, reply?: string) => {
            user.reply = reply;
            const result = await handlers.get("tool_call")!({ toolName, input }, ctx);
            return result?.block ? (result.reason as string) : true;
        };
    }

    return {
        project,
        dialogs,
        announced,
        main: () => load(permissions.extension),
        child: (access: Access = "read", paths?: string[]) =>
            load(permissions.forSubagent({ access, paths, announce: (status, tool) => announced.push(`${status} ${tool}`) })),
    };
}

test("a read-only subagent changes nothing, in any mode or with any permission", async (t) => {
    const { main, child, dialogs } = open(t);
    const call = main();
    assert.equal(await call("write", { path: "c.ts" }, "Allow for this session"), true);
    assert.equal(await call("bash", { command: "npm test" }, "Allow for this session"), true);
    setMode("auto");
    const sub = child();
    for (const [tool, input] of [
        ["write", { path: "c.ts" }],
        ["edit", { path: "src/a.ts" }],
        ["bash", { command: "npm test" }],
        ["bash", { command: "rm -rf src" }],
    ] as const) {
        assert.match(String(await sub(tool, input, "Allow once")), /only reads/, tool);
    }
    assert.equal(await sub("bash", { command: "git status" }), true);
    assert.equal(await sub("read", { path: "src/a.ts" }), true);
    assert.equal(dialogs.length, 2);
});

test("a subagent asks for secrets, and says that it is asking", async (t) => {
    const { child, dialogs, announced } = open(t);
    const sub = child();
    assert.notEqual(await sub("read", { path: ".env" }, "Block"), true);
    assert.equal(await sub("read", { path: ".env" }, "Allow once"), true);
    assert.equal(dialogs.length, 2);
    assert.deepEqual(announced, ["question read", "answered read", "question read", "answered read"]);
});

test("a verifier runs what the user allows and edits no file", async (t) => {
    const { child, dialogs } = open(t);
    setMode("auto");
    const sub = child("check");
    for (const tool of ["write", "edit"]) {
        assert.match(String(await sub(tool, { path: "src/a.ts" }, "Allow once")), /edits no file/, tool);
    }
    assert.equal(await sub("bash", { command: "git status" }), true);
    assert.equal(dialogs.length, 0);
    assert.equal(await sub("bash", { command: "npm test" }, "Allow once"), true);
    assert.equal(dialogs.length, 1);
    setMode("plan");
    assert.notEqual(await sub("bash", { command: "npm test" }, "Allow once"), true);
});

test("a writer edits only its paths, in the session's mode, and runs nothing", async (t) => {
    const { child, dialogs } = open(t);
    setMode("auto");
    const sub = child("write", ["src", "c.ts"]);
    assert.equal(await sub("write", { path: "c.ts" }), true);
    assert.equal(await sub("write", { path: "src/new/b.ts" }), true);
    for (const path of ["d.ts", "src/../d.ts", "../c.ts", "/etc/hosts", "srcs/a.ts"]) {
        assert.match(String(await sub("write", { path }, "Allow once")), /only edit these paths: src, c\.ts/, path);
    }
    for (const command of ["npm test", "echo x > src/a.ts", "rm -rf src"]) {
        assert.match(String(await sub("bash", { command }, "Allow once")), /only edits files/, command);
    }
    assert.equal(dialogs.length, 0);
    setMode("manual");
    assert.notEqual(await sub("write", { path: "c.ts" }, "Block"), true);
    assert.equal(dialogs.length, 1);
    setMode("plan");
    assert.notEqual(await sub("write", { path: "c.ts" }, "Allow once"), true);
});

test("a link inside an allowed folder does not lead a writer out of it", async (t) => {
    const { child, project } = open(t);
    setMode("auto");
    mkdirSync(join(project, "mine"), { recursive: true });
    symlinkSync(join(project, "src"), join(project, "mine", "other"));
    assert.match(String(await child("write", ["mine"])("write", { path: "mine/other/a.ts" })), /only edit these paths/);
});
