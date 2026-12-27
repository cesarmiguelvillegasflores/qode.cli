import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { texts } from "./texts.ts";

// /clear does the same as pi's /new: it starts an empty session and the previous one stays
// saved, so it is recovered with /resume.
export function clear(pi: ExtensionAPI) {
    function register() {
        pi.registerCommand("clear", {
            description: texts().description,
            handler: async (_args, ctx) => {
                await ctx.newSession({
                    // The previous session's ctx is no longer valid after the change.
                    withSession: async (added) => {
                        added.ui.notify(texts().ready, "info");
                    },
                });
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
