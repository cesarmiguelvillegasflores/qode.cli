import assert from "node:assert/strict";
import { test } from "node:test";
import { sizeTaskTool } from "../../src/extensions/workflow/size.ts";

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

// The line the user reads in the chat.
function line(details: object, expanded = false) {
    const tool = sizeTaskTool(() => {});
    const shown = tool.renderResult!({ content: [], details } as never, { expanded } as never, theme as never, {} as never);
    return shown.render(200).join("").trim();
}

test("the size says why, next to it", () => {
    assert.equal(
        line({ size: "small", reasons: [], reason: "Only changes how one section looks" }),
        "Small task · Only changes how one section looks",
    );
    assert.equal(
        line({ size: "large", reasons: ["new_feature"], reason: "Adds a cart,\nwhich the shop lacks" }),
        "Large task · new feature · Adds a cart, which the shop lacks",
    );
});

test("a size saved without a reason is still shown", () => {
    assert.equal(line({ size: "small", reasons: [] }), "Small task");
    assert.equal(line({ size: "large", reasons: ["several_parts"] }), "Large task · several parts");
});

test("expanded, it also tells the longer why and how each question was answered", () => {
    const details = { size: "large", reasons: ["new_feature"], reason: "Adds a cart", detail: "It needs a page,\nand a store." };
    assert.ok(!line(details).includes("It needs a page"));
    const full = line(details, true).replace(/ +/g, " ");
    assert.match(full, /^Large task · new feature · Adds a cart *It needs a page, and a store\./);
    assert.match(full, /new feature: yes.*across the project: no.*several parts: no.*things that could be lost: no/);
});

test("a large request is not lowered by sizing it again", async () => {
    const tool = sizeTaskTool(() => "kept");
    const small = { new_feature: false, across_project: false, several_parts: false, can_be_lost: false, reason: "r", detail: "d" };
    const result = await tool.execute("1", small, undefined, undefined, {} as never);
    assert.deepEqual(result.details, { size: "large", reasons: [], kept: true });
    assert.equal(line(result.details!, true), "Large task · already sized as large for this request");
});
