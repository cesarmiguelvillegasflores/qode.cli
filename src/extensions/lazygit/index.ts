import { copyToClipboard } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS, TECLA_LAZYGIT, nombreDeTecla } from "../../shared/shortcuts.ts";
import { EVENTO_LAZYGIT, EVENTO_REPOSITORIO, git } from "../../shared/git.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { prestarTerminal } from "../../shared/terminal.ts";
import { escaparLinea } from "../../shared/text.ts";
import { componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../shared/tui.ts";
import { ENLACE, esteSistema, ordenPara } from "./install.ts";
import { textos } from "./texts.ts";

const PROGRAMA = "lazygit";

// Abre lazygit en la terminal de qode: /lazygit, Alt+G, la rama del panel de estado o
// el botón de la vista de cambios. No viene con qode: si falta, dice cómo instalarlo.
export function lazygit(pi: ExtensionAPI) {
    let contexto: ExtensionContext | undefined;
    let abierto = false;

    async function abrir(ctx: ExtensionContext) {
        if (abierto || ctx.mode !== "tui") {
            return;
        }
        abierto = true;
        try {
            await mostrar(ctx);
        } finally {
            abierto = false;
        }
    }

    async function mostrar(ctx: ExtensionContext) {
        const ejecutar = pi.exec.bind(pi);
        const t = textos();
        const { code } = await ejecutar(PROGRAMA, ["--version"], { cwd: ctx.cwd, timeout: 5000 }).catch(() => ({ code: 1 }));
        if (code !== 0) {
            await ensenarAInstalar(ctx);
            return;
        }
        if ((await git(ejecutar, ctx.cwd, ["rev-parse", "--git-dir"])) === undefined) {
            ctx.ui.notify(t.sinGit(nombreDeTecla(TECLA_CAMBIOS)), "info");
            return;
        }
        if (!ctx.isIdle()) {
            const { titulo, detalle, si, no } = t.trabajando;
            if ((await ctx.ui.select(`${titulo}\n\n${detalle}`, [si, no])) !== si) {
                return;
            }
        }
        const fallo = await prestarTerminal(obtenerTui(ctx), {
            programa: PROGRAMA,
            args: [],
            carpeta: ctx.cwd,
        });
        // Otra rama, otro commit…
        pi.events.emit(EVENTO_REPOSITORIO, ctx.cwd);
        if (fallo !== undefined) {
            ctx.ui.notify(t.fallo(escaparLinea(fallo)), "error");
        }
    }

    async function ensenarAInstalar(ctx: ExtensionContext) {
        const t = textos();
        const orden = ordenPara(esteSistema());
        if ((await ctx.ui.select(t.instalar(orden, ENLACE), [t.copiar, t.cerrar])) !== t.copiar) {
            return;
        }
        try {
            await copyToClipboard(orden);
            ctx.ui.notify(t.copiada(nombreDeTecla(TECLA_LAZYGIT)), "info");
        } catch {
            ctx.ui.notify(t.sinCopiar, "warning");
        }
    }

    pi.events.on(EVENTO_LAZYGIT, () => {
        // Con un clic se puede pedir también durante una pregunta.
        if (contexto && sinPreguntas(obtenerTui(contexto))()) {
            void abrir(contexto);
        }
    });
    pi.on("session_shutdown", () => {
        contexto = undefined;
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        contexto = ctx;
        const tui = obtenerTui(ctx);
        ctx.ui.onTerminalInput((datos) => {
            // En los menús las teclas son suyas.
            if (!matchesKey(datos, TECLA_LAZYGIT) || isKeyRelease(datos) || !esEditor(componenteConFoco(tui))) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                void abrir(ctx);
            }
            return { consume: true };
        });
    });

    function registrar() {
        pi.registerCommand("lazygit", {
            description: textos().descripcion,
            handler: (_argumentos, ctx) => abrir(ctx),
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
