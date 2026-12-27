import assert from "node:assert/strict";
import { test } from "node:test";
import { sizeTaskTool } from "../../src/extensions/workflow/size.ts";

const theme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

// The line the user reads in the chat.
function line(details: object) {
    const tool = sizeTaskTool(() => {});
    const shown = tool.renderResult!({ content: [], details } as never, {} as never, theme as never, {} as never);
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
