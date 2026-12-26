import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import { TECLAS_ATAJOS, liberarTeclas, teclasDeAccion } from "../../shared/shortcuts.ts";
import { desplazamientoX } from "../../shared/side.ts";
import { ANCHO_MENU, Menu } from "../../shared/menu.ts";
import { componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../shared/tui.ts";
import { transparentar } from "../../shared/transparency.ts";
import { filtrarAtajos, leerAtajos } from "./catalog.ts";
import type { Atajo } from "./catalog.ts";
import { ejecutar } from "./run.ts";
import { atenderComando } from "./send.ts";
import { textos } from "./texts.ts";

// Panel con los atajos de teclado, con Ctrl+K, F1 o /hotkeys; Enter ejecuta el
// elegido. Sustituye a la lista que Pi escribe en la conversación, que solo
// está en inglés.
export function atajos(pi: ExtensionAPI) {
    let deshacer = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        let abierto = false;

        function abrir() {
            const editor = componenteConFoco(tui);
            if (abierto || !esEditor(editor)) {
                return;
            }
            abierto = true;
            elegir(ctx, tui, editor)
                .then((atajo) => {
                    // Antes de ejecutarlo: puede ser el que abre este panel.
                    abierto = false;
                    if (atajo) {
                        ejecutar(atajo, tui, editor);
                    }
                })
                .catch((error: unknown) => {
                    abierto = false;
                    ctx.ui.notify(
                        textos().fallo(error instanceof Error ? error.message : String(error)),
                        "error",
                    );
                });
        }

        const { vigilar, deshacer: soltar } = atenderComando("/hotkeys", abrir);
        deshacer = soltar;

        // Ctrl+K es de Pi, que avisaría del conflicto con `registerShortcut()`.
        ctx.ui.onTerminalInput((datos) => {
            liberarTeclas(getKeybindings());
            const editor = componenteConFoco(tui);
            // En los menús de Pi la tecla conserva su función.
            if (!esEditor(editor)) {
                return undefined;
            }
            vigilar(editor);
            if (isKeyRelease(datos) || !TECLAS_ATAJOS.some((tecla) => matchesKey(datos, tecla))) {
                return undefined;
            }
            if (!isKeyRepeat(datos)) {
                abrir();
            }
            return { consume: true };
        });
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
    });
}

function elegir(ctx: ExtensionContext, tui: TUI, editor: EditorComponent) {
    // Fuera del borde del panel se ve la conversación.
    transparentar(tui);
    return ctx.ui.custom<Atajo | undefined>(
        (_tui, theme, _teclas, terminar) =>
            new Menu({
                id: "atajos",
                elementos: leerAtajos(teclasDeAccion, tui.mode === "fullscreen"),
                filtrar: filtrarAtajos,
                teclasDe: ({ teclas }) => teclas,
                textos: textos().menu,
                atajos: TECLAS_ATAJOS,
                theme,
                filasTerminal: () => tui.terminal.rows,
                borde: (texto) => editor.borderColor?.(texto) ?? texto,
                // Tab no hace nada: un atajo no admite argumentos.
                alElegir: (atajo, accion) => {
                    if (accion === "confirmar") {
                        terminar(atajo);
                    }
                },
                cerrar: () => terminar(undefined),
            }),
        {
            overlay: true,
            overlayOptions: {
                anchor: "center",
                width: ANCHO_MENU,
                visible: sinPreguntas(tui),
                // Durante una lección de la ayuda, null va a su izquierda.
                offsetX: desplazamientoX(ANCHO_MENU, tui.terminal.columns),
            },
        },
    );
}
