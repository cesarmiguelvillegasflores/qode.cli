import { homedir } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import { choosesBrowser, findChromium, isProgram } from "./chromium.ts";
import { createPathSetter } from "./environment.ts";

// Outside the function: it runs again on /reload and must know what it had set.
const setPath = createPathSetter(process.env);

// The browser of Playwright's MCP server. Everything is set here and not at session_start, when
// pi already starts the servers.
export function browser() {
    const { platform, env } = process;
    // The project's is read even if it is not trusted: it can only make qode leave it alone.
    const files = [join(getAgentDir(), "mcp.json"), join(process.cwd(), CONFIG_DIR_NAME, "mcp.json")];
    setPath(() => (choosesBrowser(files) ? undefined : findChromium({ platform, env, home: homedir(), isProgram })));
}
