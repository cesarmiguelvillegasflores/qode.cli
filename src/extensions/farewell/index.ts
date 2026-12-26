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

// Al cerrar con el teclado o /quit, Pi para su TUI antes de avisar; con una
// señal o sin terminal, después, y entonces no hay dónde escribir. El campo no
// está en el tipo público.
function isStopped(tui: TUI) {
    return (tui as unknown as { stopped?: boolean }).stopped === true;
}

// Al cerrar vuelve el fondo de la terminal, sobre el que el texto de un tema
// podría no verse: los datos van con el color de texto de ella.
function createPaint(tui: TUI, ctx: ExtensionContext): Paint {
    return (color, text) => {
        if (color === "logo") {
            return paintWith(tui, ctx.ui.theme, "logo", text);
        }
        return color === "label" ? `\x1b[2m${text}\x1b[22m` : text;
    };
}

// La despedida al cerrar qode.cli: null y el resumen de la sesión, en vez de la
// conversación y el comando de Pi. Va la última en cli.ts: después de `temas`,
// que devuelve a la terminal sus colores.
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
