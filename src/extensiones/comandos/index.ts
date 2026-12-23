import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { AutocompleteProvider, EditorComponent } from "@earendil-works/pi-tui";
import { atenuarDetras } from "../../comun/atenuar.ts";
import { ATAJO_COMANDOS, liberarTeclas, teclasDeAccion } from "../../comun/atajos.ts";
import { ANCHO_MENU, Menu } from "../../comun/menu.ts";
import type { Accion } from "../../comun/menu.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../comun/tui.ts";
import { filtrarComandos, leerComandos } from "./catalogo.ts";
import type { Comando } from "./catalogo.ts";
import { ejecutar, escribir } from "./editor.ts";
import { textos } from "./textos.ts";

interface Eleccion {
    comando: Comando;
    accion: Accion;
}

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
            liberarTeclas(getKeybindings());
            if (isKeyRelease(datos) || !matchesKey(datos, ATAJO_COMANDOS)) {
                return undefined;
            }
            // En los selectores de Pi la tecla conserva su función.
            const editor = componenteConFoco(obtenerTui(ctx));
            if (!esEditor(editor)) {
                return undefined;
            }
            if (!abierto && proveedor && !isKeyRepeat(datos)) {
                abierto = true;
                abrir(ctx, proveedor, editor)
                    .catch((error: unknown) => {
                        ctx.ui.notify(
                            textos().fallo(error instanceof Error ? error.message : String(error)),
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
                    const menu = new Menu({
                        elementos: lista,
                        filtrar: filtrarComandos,
                        teclasDe: ({ teclas, accion }) =>
                            teclas ?? (accion ? teclasDeAccion(accion) : []),
                        textos: textos(),
                        atajos: [ATAJO_COMANDOS],
                        theme,
                        filasTerminal: () => tui.terminal.rows,
                        borde: (texto) => editor.borderColor?.(texto) ?? texto,
                        alElegir: (comando, accion) => terminar({ comando, accion }),
                        cerrar: () => terminar(undefined),
                    });
                    atenuarDetras(tui, menu, theme);
                    return menu;
                },
                { overlay: true, overlayOptions: { anchor: "center", width: ANCHO_MENU } },
            );
            // El comando puede tardar (/compact): el menú ya se puede reabrir.
            abierto = false;
            // Cambiar el texto del editor no lo redibuja.
            try {
                if (eleccion?.accion === "confirmar") {
                    await ejecutar(editor, eleccion.comando.nombre);
                } else if (eleccion) {
                    escribir(editor, eleccion.comando.nombre);
                }
            } finally {
                redibujar();
            }
        }
    });
}
