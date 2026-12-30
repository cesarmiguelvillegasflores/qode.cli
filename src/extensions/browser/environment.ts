import { choosesIn } from "./chromium.ts";

// Playwright's server is told what to do with environment variables, which it inherits from
// qode: they work with whatever entry the user has in mcp.json, whose own arguments win.

const PATH = "PLAYWRIGHT_MCP_EXECUTABLE_PATH";

/** Sets the path of the browser, unless the user already chose one in their environment. */
export function createPathSetter(env: NodeJS.ProcessEnv) {
    let ours: string | undefined;
    return (find: () => string | undefined) => {
        // What it set before may no longer hold: the user may have changed mcp.json.
        if (ours !== undefined && env[PATH] === ours) {
            delete env[PATH];
        }
        ours = choosesIn(env) ? undefined : find();
        if (ours !== undefined) {
            env[PATH] = ours;
        }
    };
}
