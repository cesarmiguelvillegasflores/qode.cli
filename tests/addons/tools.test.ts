import assert from "node:assert/strict";
import { test } from "node:test";
import { toolList, toolRows } from "../../src/extensions/addons/tools.ts";
import { texts } from "../../src/extensions/addons/texts.ts";

type Tool = Parameters<typeof toolRows>[1][number];

const tool = (name: string, extra: Partial<Record<string, unknown>> = {}) =>
    ({ name, description: `Does ${name}`, parameters: {}, exposure: "codemode", ...extra }) as unknown as Tool;

test("a server's tools are listed, those that only read apart, with what they are given", () => {
    const t = texts().toolList;
    const rows = toolRows(
        "my-docs",
        [
            tool("mcp__my_docs__write", {
                description: "Writes \x1b]0;t\x07",
                parameters: { properties: { path: { type: "string", description: "Where\n\nto" } }, required: ["path"] },
            }),
            tool("mcp__my_docs__read", { annotations: { readOnlyHint: true } }),
            tool("mcp__my_docs__gone", { exposure: "hidden" }),
            tool("mcp__other__read"),
        ],
        t,
    );
    assert.deepEqual(
        rows.map(({ title, group }) => [title, group]),
        [
            ["read", t.onlyRead],
            ["write", t.changing],
        ],
    );
    const said = rows[1]!.markdown();
    assert.ok(!said.includes("\x1b"));
    assert.ok(said.includes(`- **path** (string, ${t.required}): Where to`));
    assert.ok(rows[0]!.markdown().includes(t.none));
});

test("without any saying whether it only reads, they are not told apart", () => {
    const t = texts().toolList;
    const rows = toolRows("a", [tool("mcp__a__y"), tool("mcp__a__x")], t);
    assert.deepEqual(rows.map(({ title, group }) => [title, group]), [["x", t.all], ["y", t.all]]);
});

test("under a server, its tools go in one line each, by group", () => {
    const t = texts().toolList;
    const said = toolList(
        "a",
        [
            tool("mcp__a__read", { description: "Reads.\nThen much more.", annotations: { readOnlyHint: true } }),
            tool("mcp__a__write", { annotations: { readOnlyHint: false } }),
        ],
        t,
    );
    assert.equal(said, `## ${t.onlyRead} (1)\n\n- **read**: Reads.\n\n## ${t.changing} (1)\n\n- **write**: Does mcp__a__write`);
});
