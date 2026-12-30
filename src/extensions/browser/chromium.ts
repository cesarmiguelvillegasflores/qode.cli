import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { posix, win32 } from "node:path";

export interface System {
    platform: NodeJS.Platform;
    env: NodeJS.ProcessEnv;
    home: string;
    isProgram: (path: string) => boolean;
}

export function isProgram(path: string) {
    try {
        accessSync(path, constants.X_OK);
        return statSync(path).isFile();
    } catch {
        return false;
    }
}

// Where Playwright looks for Chrome, the browser it uses unless told otherwise (its `chrome`
// channel), and where Chromium may be.
function places({ platform, env, home }: System): { chrome: string[]; chromium: string[] } {
    if (platform === "win32") {
        const folders = [env["LOCALAPPDATA"], env["PROGRAMFILES"], env["PROGRAMFILES(X86)"]].filter(
            (folder) => folder !== undefined,
        );
        const inEach = (...path: string[]) => folders.map((folder) => win32.join(folder, ...path));
        return {
            chrome: inEach("Google", "Chrome", "Application", "chrome.exe"),
            chromium: inEach("Chromium", "Application", "chrome.exe"),
        };
    }
    if (platform === "darwin") {
        const app = "Applications/Chromium.app/Contents/MacOS/Chromium";
        return {
            chrome: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
            chromium: [posix.join("/", app), posix.join(home, app)],
        };
    }
    const folders = (env["PATH"] ?? "").split(":").filter((folder) => posix.isAbsolute(folder));
    return {
        chrome: ["/opt/google/chrome/chrome"],
        chromium: ["chromium", "chromium-browser"].flatMap((name) =>
            [...folders, "/snap/bin"].map((folder) => posix.join(folder, name)),
        ),
    };
}

/** Chromium's path, only if Playwright would not find Chrome. */
export function findChromium(system: System) {
    const { chrome, chromium } = places(system);
    return chrome.some(system.isProgram) ? undefined : chromium.find(system.isProgram);
}

const CHOICES = /^--(browser|executable-path|config|cdp-endpoint|endpoint|extension)(=|$)/;
const CHOICE_VARIABLES = [
    "PLAYWRIGHT_MCP_BROWSER",
    "PLAYWRIGHT_MCP_EXECUTABLE_PATH",
    "PLAYWRIGHT_MCP_CONFIG",
    "PLAYWRIGHT_MCP_CDP_ENDPOINT",
    "PLAYWRIGHT_MCP_EXTENSION",
];

export const choosesIn = (env: object) => CHOICE_VARIABLES.some((name) => name in env);

/**
 * Whether a Playwright server of these mcp.json files says which browser it uses. Chromium's path
 * would win over a `--browser firefox`, and break it.
 */
export function choosesBrowser(files: readonly string[]) {
    return files.some((file) => {
        try {
            const { mcpServers } = JSON.parse(readFileSync(file, "utf8")) as { mcpServers?: object };
            return Object.values(mcpServers ?? {}).some((entry: { command?: unknown; args?: unknown; env?: object }) => {
                const words = [entry.command, ...(Array.isArray(entry.args) ? entry.args : [])].map(String);
                return (
                    words.some((word) => word.includes("playwright")) &&
                    (words.some((word) => CHOICES.test(word)) || choosesIn(entry.env ?? {}))
                );
            });
        } catch {
            // It does not exist or is not valid: pi already warns about that.
            return false;
        }
    });
}
