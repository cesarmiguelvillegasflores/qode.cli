import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { AutocompleteProvider, Component, EditorComponent, Keybinding, TUI } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { liberarAtajo } from "./atajo.ts";
import { leerComandos } from "./catalogo.ts";
import { ejecutar, escribir, esEditor } from "./editor.ts";
import { ANCHO_MENU, Menu } from "./menu.ts";
import type { Eleccion } from "./menu.ts";

type TuiConFoco = TUI & { getFocusedComponent?(): Component | null };

// Menú de comandos con Ctrl+P. Pi reserva esa tecla para cambiar de modelo y
// descarta los `registerShortcut()` que la usan, así que se lee antes de que
// llegue al editor.
export function comandos(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        let proveedor: AutocompleteProvider | undefined;
        let abierto = false;

        // Pi vuelve a llamar a esta función cuando cambia la lista de comandos.
        ctx.ui.addAutocompleteProvider((actual) => (proveedor = actual));

        ctx.ui.onTerminalInput((datos) => {
            // En cada tecla: /reload relee keybindings.json tras session_start.
            liberarAtajo(getKeybindings());
            if (isKeyRelease(datos) || !matchesKey(datos, ATAJO_COMANDOS)) {
                return undefined;
            }
            // En los selectores de Pi la tecla conserva su función.
            const editor = componenteConFoco(ctx);
            if (!esEditor(editor)) {
                return undefined;
            }
            if (!abierto && proveedor && !isKeyRepeat(datos)) {
                abierto = true;
                abrir(ctx, proveedor, editor)
                    .catch((error: unknown) => {
                        ctx.ui.notify(
                            `Command menu failed: ${error instanceof Error ? error.message : String(error)}`,
                            "error",
                        );
                    })
                    .finally(() => (abierto = false));
            }
            return { consume: true };
        });

        async function abrir(
            ctx: ExtensionContext,
            proveedor: AutocompleteProvider,
            editor: EditorComponent,
        ) {
            const lista = await leerComandos(
                proveedor,
                new Map(pi.getCommands().map(({ name, source }) => [name, source])),
            );
            let redibujar = () => {};
            const eleccion = await ctx.ui.custom<Eleccion | undefined>(
                (tui, theme, _teclas, terminar) => {
                    redibujar = () => tui.requestRender();
                    return new Menu({
                        comandos: lista,
                        theme,
                        filasTerminal: () => tui.terminal.rows,
                        teclasDe: (accion) =>
                            getKeybindings().getKeys(accion as Keybinding).join(", "),
                        terminar,
                    });
                },
                { overlay: true, overlayOptions: { anchor: "center", width: ANCHO_MENU } },
            );
            // El comando puede tardar (/compact): el menú ya se puede reabrir.
            abierto = false;
            // Cambiar el texto del editor no lo redibuja.
            try {
                if (eleccion?.accion === "ejecutar") {
                    await ejecutar(editor, eleccion.nombre);
                } else if (eleccion) {
                    escribir(editor, eleccion.nombre);
                }
            } finally {
                redibujar();
            }
        }
    });
}

// Pi solo da acceso a su TUI al crear un componente: este overlay termina
// antes de mostrarse. `getFocusedComponent()` existe en sus dos TUI, pero no en
// el tipo público.
function componenteConFoco(ctx: ExtensionContext) {
    let foco: Component | null = null;
    void ctx.ui.custom<void>(
        (tui, _theme, _teclas, terminar) => {
            foco = (tui as TuiConFoco).getFocusedComponent?.() ?? null;
            terminar();
            return { render: () => [], invalidate() {} };
        },
        { overlay: true },
    );
    return foco as Component | null;
}
