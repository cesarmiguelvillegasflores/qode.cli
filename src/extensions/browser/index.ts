import { homedir } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { readSetting, saveSetting, settingsPath } from "../../shared/settings.ts";
import { escapeLine } from "../../shared/text.ts";
import { choosesBrowser, findChromium, isProgram } from "./chromium.ts";
import { applyVisibility, createPathSetter, isVisible, wantsVisible } from "./environment.ts";
import { texts } from "./texts.ts";

const COMMAND = "qode:browser";
const SETTING = "browserVisible";

// Outside the function: it runs again on /reload and must know what it had set.
const setPath = createPathSetter(process.env);

// The browser of Playwright's MCP server: which one it is, and whether it is seen
// (/qode:browser). Everything is set here and not at session_start, when pi already starts the
// servers.
export function browser(pi: ExtensionAPI) {
    const { platform, env } = process;
    // The project's is read even if it is not trusted: it can only make qode leave it alone.
    const files = [join(getAgentDir(), "mcp.json"), join(process.cwd(), CONFIG_DIR_NAME, "mcp.json")];
    setPath(() => (choosesBrowser(files) ? undefined : findChromium({ platform, env, home: homedir(), isProgram })));
    applyVisibility(env, readSetting(settingsPath(), SETTING));

    function register() {
        pi.registerCommand(COMMAND, {
            description: texts().command,
            handler: async (args, ctx) => {
                const visible = wantsVisible(args, isVisible(env));
                try {
                    saveSetting(settingsPath(), SETTING, visible);
                } catch (error) {
                    ctx.ui.notify(texts().failure(escapeLine(String(error))), "error");
                    return;
                }
                applyVisibility(env, visible);
                ctx.ui.notify(visible ? texts().on : texts().off, "info");
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
