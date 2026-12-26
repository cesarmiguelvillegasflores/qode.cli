import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { findContainer, getTui, isEditor } from "../../shared/tui.ts";
import { recentPrompts } from "./prompts.ts";

// The folder whose prompts each editor already has. It outlives /new and /reload, and so does
// the editor with what was typed.
const filled = new WeakMap<object, string>();

// Pi's up arrow recalls what was sent since it started and in a resumed session. This adds the
// prompts of the project's other sessions, so it also works in a new one.
export function history(pi: ExtensionAPI) {
    pi.on("session_start", async (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const editor = findContainer(getTui(ctx))?.children.find(isEditor);
        if (!editor?.addToHistory || filled.get(editor) === ctx.cwd) {
            return;
        }
        filled.set(editor, ctx.cwd);
        // Pi adds those of a resumed session afterwards, so they end up as the latest.
        for (const prompt of await recentPrompts(ctx.sessionManager.getSessionDir(), ctx.cwd)) {
            editor.addToHistory(prompt);
        }
    });
}
