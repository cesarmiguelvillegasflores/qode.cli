import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { setMode } from "../../src/shared/mode.ts";
import { createPermissions } from "../../src/extensions/permissions/index.ts";
import { createFolders } from "./folders.ts";

afterEach(() => setMode("manual"));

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
        dialogs,
        announced,
        main: () => load(permissions.extension),
        child: () =>
            load(permissions.forSubagent({ readOnly: true, announce: (status, tool) => announced.push(`${status} ${tool}`) })),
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
