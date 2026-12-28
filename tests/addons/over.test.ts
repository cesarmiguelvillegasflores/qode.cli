import assert from "node:assert/strict";
import { test } from "node:test";
import { initTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import { overScreen } from "../../src/extensions/addons/over.ts";

initTheme("dark");

test("the screen's menus open over it, not in the editor's place", async () => {
    const tui = { terminal: { rows: 30, columns: 120 }, children: [new Container()], requestRender() {} };
    const theme = { fg: (_c: string, t: string) => t, bold: (t: string) => t, getBgAnsi: () => "" };
    const opened: (boolean | undefined)[] = [];
    let shown: { render(width: number): string[]; handleInput(data: string): void } | undefined;
    const ctx = {
        cwd: "/project",
        ui: {
            theme,
            custom: (factory: Function, options?: { overlay?: boolean }) =>
                new Promise((done) => {
                    // The one that reads pi's TUI closes at once.
                    const component = factory(tui, theme, {}, done);
                    if (component instanceof Promise) {
                        opened.push(options?.overlay);
                        void component.then((menu) => (shown = menu));
                    }
                }),
        },
    } as unknown as ExtensionContext;
    const centered = overScreen(ctx);
    assert.equal(centered.cwd, "/project");
    const answer = centered.ui.confirm("Remove it?", "It is moved.");
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(opened, [true]);
    assert.match(shown!.render(78).join("\n"), /Remove it\?/);
    shown!.handleInput("\r");
    assert.equal(await answer, true);
});
