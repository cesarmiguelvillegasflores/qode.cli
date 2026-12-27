import type {
    ExtensionAPI,
    ExtensionContext,
    SessionManager,
} from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { abbreviateFolder } from "../../shared/folder.ts";
import { readBranch } from "../../shared/git.ts";
import { realModel } from "../../shared/model.ts";
import { paintWith } from "../../shared/roles.ts";
import { getTui } from "../../shared/tui.ts";
import { readActivity } from "./data.ts";
import { silencePiCommand, resumeCommand } from "./resume.ts";
import { closeWithoutConversation } from "./exit.ts";
import { drawFarewell } from "./card.ts";
import type { Paint, Summary } from "./card.ts";

// On closing with the keyboard or /quit, pi stops its TUI before emitting; with a signal or
// without a terminal, after, and then there is nowhere to write. The field is not in the public
// type.
function isStopped(tui: TUI) {
    return (tui as unknown as { stopped?: boolean }).stopped === true;
}

// On closing, the terminal's background comes back, on which a theme's text might not be
// visible: the data goes in the terminal's text color.
function createPaint(tui: TUI, ctx: ExtensionContext): Paint {
    return (color, text) => {
        if (color === "logo") {
            return paintWith(tui, ctx.ui.theme, "logo", text);
        }
        return color === "label" ? `\x1b[2m${text}\x1b[22m` : text;
    };
}

// The farewell on closing qode.cli: null and the session's summary, instead of pi's
// conversation and command. It goes last in cli.ts: after `themes`, which gives the terminal
// its colors back.
export function farewell(pi: ExtensionAPI) {
    let tui: TUI | undefined;
    closeWithoutConversation();

    async function summarize(ctx: ExtensionContext): Promise<Summary | undefined> {
        const session = ctx.sessionManager as SessionManager;
        const activity = readActivity(session.getEntries(), session.getSessionName());
        return (
            activity && {
                ...activity,
                duration: process.uptime() * 1000,
                model: realModel(ctx)?.id,
                folder: abbreviateFolder(ctx.cwd),
                branch: await readBranch(pi.exec.bind(pi), ctx.cwd),
                command: resumeCommand(session),
            }
        );
    }

    pi.on("session_start", (_e, ctx) => {
        tui = ctx.mode === "tui" ? getTui(ctx) : undefined;
    });

    pi.on("session_shutdown", async ({ reason }, ctx) => {
        if (reason !== "quit" || !tui || !isStopped(tui)) {
            return;
        }
        const lines = drawFarewell(
            await summarize(ctx),
            tui.terminal.columns,
            createPaint(tui, ctx),
        );
        tui.terminal.write(`${lines.join("\n")}\n`);
        silencePiCommand(ctx.sessionManager as SessionManager);
    });
}
