import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { fetchTool, searchTool } from "./tools.ts";

// Searching the web and reading a page. Each one is registered only if no extension of the user
// already offers that: theirs wins, and the model does not get two of the same. It is known once
// every extension has loaded, so they are registered when the session starts.
export function web(pi: ExtensionAPI) {
    pi.on("session_start", () => {
        const names = new Set(pi.getAllTools().map(({ name }) => name));
        if (!names.has("web_search")) {
            pi.registerTool(searchTool);
        }
        if (!names.has("web_fetch")) {
            pi.registerTool(fetchTool);
        }
    });
}
