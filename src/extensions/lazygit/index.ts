import { copyToClipboard } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { CHANGES_KEY, LAZYGIT_KEY, keyName } from "../../shared/shortcuts.ts";
import { LAZYGIT_EVENT, REPOSITORY_EVENT, git } from "../../shared/git.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { lendTerminal } from "../../shared/terminal.ts";
import { escapeLine } from "../../shared/text.ts";
import { canOpenScreen, getTui, noQuestions } from "../../shared/tui.ts";
import { LINK, thisSystem, commandFor } from "./install.ts";
import { texts } from "./texts.ts";

const PROGRAM = "lazygit";

// Opens lazygit in qode's terminal: /lazygit, Alt+G, the branch in the status panel or the
// button in the changes view. It does not come with qode: if it is missing, says how to install
// it.
export function lazygit(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    let isOpen = false;

    async function open(ctx: ExtensionContext) {
        if (isOpen || ctx.mode !== "tui") {
            return;
        }
        isOpen = true;
        try {
            await show(ctx);
        } finally {
            isOpen = false;
        }
    }

    async function show(ctx: ExtensionContext) {
        const execute = pi.exec.bind(pi);
        const t = texts();
        const { code } = await execute(PROGRAM, ["--version"], { cwd: ctx.cwd, timeout: 5000 }).catch(() => ({ code: 1 }));
        if (code !== 0) {
            await showHowToInstall(ctx);
            return;
        }
        if ((await git(execute, ctx.cwd, ["rev-parse", "--git-dir"])) === undefined) {
            ctx.ui.notify(t.noGit(keyName(CHANGES_KEY)), "info");
            return;
        }
        if (!ctx.isIdle()) {
            const { title, detail, yes, no } = t.working;
            if ((await ctx.ui.select(`${title}\n\n${detail}`, [yes, no])) !== yes) {
                return;
            }
        }
        const failure = await lendTerminal(getTui(ctx), {
            program: PROGRAM,
            args: [],
            folder: ctx.cwd,
        });
        // Another branch, another commit…
        pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
        if (failure !== undefined) {
            ctx.ui.notify(t.failure(escapeLine(failure)), "error");
        }
    }

    async function showHowToInstall(ctx: ExtensionContext) {
        const t = texts();
        const order = commandFor(thisSystem());
        if ((await ctx.ui.select(t.install(order, LINK), [t.copy, t.close])) !== t.copy) {
            return;
        }
        try {
            await copyToClipboard(order);
            ctx.ui.notify(t.copiedOne(keyName(LAZYGIT_KEY)), "info");
        } catch {
            ctx.ui.notify(t.notCopying, "warning");
        }
    }

    pi.events.on(LAZYGIT_EVENT, () => {
        // A click can also ask for it during a question.
        if (context && noQuestions(getTui(context))()) {
            void open(context);
        }
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        context = ctx;
        const tui = getTui(ctx);
        ctx.ui.onTerminalInput((data) => {
            // In the menus the keys are theirs; over a question it can be opened.
            if (!matchesKey(data, LAZYGIT_KEY) || isKeyRelease(data) || !canOpenScreen(tui)) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void open(ctx);
            }
            return { consume: true };
        });
    });

    function register() {
        pi.registerCommand("lazygit", {
            description: texts().description,
            handler: (_args, ctx) => open(ctx),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
