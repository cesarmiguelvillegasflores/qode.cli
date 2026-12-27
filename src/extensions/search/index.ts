import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { toActivate, RULE, hasSearch } from "./tools.ts";

// Activates grep, find and ls, so the model explores the project without asking permission for
// each search.
export function search(pi: ExtensionAPI) {
    pi.on("session_start", (event) => {
        // Pi keeps the session's active tools on /reload.
        if (event.reason === "reload") {
            return;
        }
        const activeOnes = pi.getActiveTools();
        const newOnes = toActivate(activeOnes, pi.getSettings().defaultTools);
        if (newOnes.length > 0) {
            // Pi ignores those --tools or --exclude-tools leave out.
            pi.setActiveTools([...activeOnes, ...newOnes]);
        }
    });

    pi.on("before_agent_start", (event) => {
        const options = event.systemPromptOptions;
        if (hasSearch(options.selectedTools)) {
            options.promptGuidelines.push(RULE);
        }
    });
}
