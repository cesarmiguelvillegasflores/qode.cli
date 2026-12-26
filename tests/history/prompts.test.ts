import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { recentPrompts } from "../../src/extensions/history/prompts.ts";

test("recalls what was sent in the project's sessions, from the oldest to the newest", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-history-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const session = (name: string, cwd: string, changed: number, messages: object[]) => {
        const entries = [
            { type: "session", version: 3, id: name, cwd },
            ...messages.map((message, i) => ({ type: "message", id: `${name}${i}`, message })),
        ];
        const path = join(folder, `${name}.jsonl`);
        writeFileSync(path, `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\nbroken {\n`);
        utimesSync(path, changed, changed);
    };
    const user = (timestamp: number, content: unknown) => ({ role: "user", content, timestamp });

    session("old", "/project", 100, [
        user(1, "first"),
        { role: "assistant", content: [{ type: "text", text: "reply" }], timestamp: 2 },
        user(3, [{ type: "text", text: "with an image" }, { type: "image", data: "", mimeType: "image/png" }]),
        { role: "bashExecution", command: "ls", excludeFromContext: true, timestamp: 4 },
    ]);
    session("new", "/project", 200, [
        user(5, '<skill name="notes" location="/s/SKILL.md">\nLong instructions.\n</skill>\n\nabout today'),
        user(6, "first"),
    ]);
    session("elsewhere", "/other", 300, [user(7, "not this one")]);

    assert.deepEqual(await recentPrompts(folder, "/project"), [
        "with an image",
        "!!ls",
        "/skill:notes about today",
        "first",
    ]);
    assert.deepEqual(await recentPrompts(join(folder, "none"), "/project"), []);
});
