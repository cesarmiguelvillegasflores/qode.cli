import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { ATAJO_ATAJOS, teclasDeAccion } from "../../comun/atajos.ts";
import { ANCHO_MENU, Menu } from "../../comun/menu.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { filtrarAtajos, leerAtajos } from "./catalogo.ts";
import { atenderComando } from "./envio.ts";
import { textos } from "./textos.ts";

// Panel con los atajos de teclado, con F1 o /hotkeys. Sustituye a la lista que
// Pi escribe en la conversación, que solo está en inglés.
export function atajos(pi: ExtensionAPI) {
    let abierto = false;
    let deshacer = () => {};

    function abrir(ctx: ExtensionContext) {
        if (abierto) {
            return;
        }
        const editor = componenteConFoco(obtenerTui(ctx));
        if (!esEditor(editor)) {
            return;
        }
        abierto = true;
        mostrar(ctx, editor)
            .catch((error: unknown) => {
                ctx.ui.notify(
                    textos().fallo(error instanceof Error ? error.message : String(error)),
                    "error",
                );
            })
            .finally(() => (abierto = false));
    }

    pi.registerShortcut(ATAJO_ATAJOS, {
        description: textos().descripcion,
        handler: (ctx) => abrir(ctx),
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        const { vigilar, deshacer: soltar } = atenderComando("/hotkeys", () => abrir(ctx));
        deshacer = soltar;
        ctx.ui.onTerminalInput(() => {
            const editor = componenteConFoco(tui);
            if (esEditor(editor)) {
                vigilar(editor);
            }
            return undefined;
        });
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
    });
}

function mostrar(ctx: ExtensionContext, editor: EditorComponent) {
    return ctx.ui.custom<void>(
        (tui, theme, _teclas, terminar) =>
            new Menu({
                elementos: leerAtajos(teclasDeAccion, tui.mode === "fullscreen"),
                filtrar: filtrarAtajos,
                teclasDe: ({ teclas }) => teclas,
                textos: textos().menu,
                atajo: ATAJO_ATAJOS,
                theme,
                filasTerminal: () => tui.terminal.rows,
                borde: (texto) => editor.borderColor?.(texto) ?? texto,
                cerrar: () => terminar(),
            }),
        { overlay: true, overlayOptions: { anchor: "center", width: ANCHO_MENU } },
    );
}
