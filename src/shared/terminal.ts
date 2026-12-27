import { spawn } from "node:child_process";
import type { TUI } from "@earendil-works/pi-tui";

const WINDOWS = process.platform === "win32";

// What is written on the other one is not left on returning.
const OTHER_SCREEN = "\x1b[?1049h";
const NORMAL_SCREEN = "\x1b[?1049l";

export interface Program {
    program: string;
    args: readonly string[];
    folder: string;
}

/**
 * Hands the terminal to a program until it closes. Returns why it failed, or undefined if it
 * ended well. The agent goes on: that is why `spawnSync` will not do.
 *
 * `message` is what is read meanwhile, if the program does not draw on it.
 */
export async function lendTerminal(tui: TUI, program: Program, message?: string): Promise<string | undefined> {
    // Without dumping the conversation, which will be back in its place.
    tui.stop({ preserveScreen: true });
    if (message !== undefined) {
        tui.terminal.write(`${OTHER_SCREEN}\x1b[2J\x1b[H${message}`);
    }
    try {
        return await launch(program, "inherit");
    } finally {
        if (message !== undefined) {
            tui.terminal.write(NORMAL_SCREEN);
        }
        tui.start();
        tui.requestRender(true);
    }
}

/**
 * Opens a program with its own window, which goes on even if qode is closed. Returns the same.
 */
export function openWindow(program: Program) {
    return launch(program, "ignore");
}

function launch({ program, args, folder }: Program, stdio: "inherit" | "ignore"): Promise<string | undefined> {
    return new Promise((resolveIt) => {
        // On Windows many are a .cmd, which only opens its console.
        const proc = WINDOWS
            ? spawn([program, ...args].map((part) => `"${part}"`).join(" "), { cwd: folder, stdio, shell: true })
            : spawn(program, args, { cwd: folder, stdio, detached: stdio === "ignore" });
        if (stdio === "ignore") {
            proc.unref();
        }
        proc.on("error", (error) => resolveIt(error.message));
        proc.on("close", (code, signalFlag) => resolveIt(code === 0 ? undefined : String(code ?? signalFlag)));
    });
}
