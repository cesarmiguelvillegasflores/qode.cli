import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { AutocompleteProvider, EditorComponent, OverlayBounds, OverlayHandle } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS, liberarTeclas, teclasDeAccion } from "../../shared/shortcuts.ts";
import { EVENTO_COMANDO } from "../../shared/command.ts";
import type { AvisoComando } from "../../shared/command.ts";
import { desplazamientoX } from "../../shared/side.ts";
import { ANCHO_MENU, Menu } from "../../shared/menu.ts";
import type { Accion } from "../../shared/menu.ts";
import { componenteConFoco, esEditor, obtenerTui, sinPreguntas } from "../../shared/tui.ts";
import { EVENTO_ZONAS, claveDeZonas } from "../../shared/zones.ts";
import type { AvisoZonas, Zona } from "../../shared/zones.ts";
import { transparentar } from "../../shared/transparency.ts";
import { filtrarComandos, leerComandos } from "./catalog.ts";
import type { Comando } from "./catalog.ts";
import { ejecutar, escribir } from "../../shared/run.ts";
import { textos } from "./texts.ts";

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
            let handle: OverlayHandle | undefined;
            let cerrado = false;
            let avisadas = "";
            const avisar = (zonas: Zona[]) => {
                const clave = claveDeZonas(zonas);
                if (clave !== avisadas) {
                    avisadas = clave;
                    pi.events.emit(EVENTO_ZONAS, { origen: "menu", zonas } satisfies AvisoZonas);
                }
            };
            const eleccion = await ctx.ui.custom<Eleccion | undefined>(
                (tui, theme, _teclas, terminar) => {
                    redibujar = () => tui.requestRender();
                    // Fuera del borde del menú se ve la conversación.
                    transparentar(tui);
                    return new Menu({
                        id: "comandos",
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
                        // Dónde está el panel y cada comando, para la ayuda. Pi
                        // calcula dónde queda el panel después de dibujarlo.
                        alDibujar: (filas) =>
                            queueMicrotask(() => {
                                const caja = handle?.getBounds();
                                if (caja && !cerrado) {
                                    avisar(zonasDelMenu(caja, filas));
                                }
                            }),
                    });
                },
                {
                    overlay: true,
                    overlayOptions: {
                        anchor: "center",
                        width: ANCHO_MENU,
                        visible: sinPreguntas(obtenerTui(ctx)),
                        // Durante una lección de la ayuda, null va a su izquierda.
                        offsetX: desplazamientoX(ANCHO_MENU, obtenerTui(ctx).terminal.columns),
                    },
                    onHandle: (nuevo) => (handle = nuevo),
                },
            );
            cerrado = true;
            avisar([]);
            // El comando puede tardar (/compact): el menú ya se puede reabrir.
            abierto = false;
            // Cambiar el texto del editor no lo redibuja.
            try {
                if (eleccion?.accion === "confirmar") {
                    pi.events.emit(EVENTO_COMANDO, { nombre: eleccion.comando.nombre } satisfies AvisoComando);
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

// El panel entero y una zona por cada comando visible, que la ayuda puede
// señalar. `fila` cuenta desde el borde de arriba del panel. El elegido va
// primero: quien busca «el primer comando que empieza por…» señala ese si
// coincide.
export function zonasDelMenu(
    caja: OverlayBounds,
    filas: { fila: number; elemento: Comando; elegido: boolean }[],
): Zona[] {
    const ordenadas = [...filas.filter(({ elegido }) => elegido), ...filas.filter(({ elegido }) => !elegido)];
    return [
        { id: "menu", fila: caja.row, col: caja.col, ancho: caja.width, alto: caja.height },
        ...ordenadas.map(({ fila, elemento }) => ({
            id: `comando:${elemento.nombre}`,
            fila: caja.row + fila,
            col: caja.col + 1,
            ancho: caja.width - 2,
            alto: 1,
            // Sobre los lados del panel, sin tapar las filas de alrededor.
            borde: "flechas" as const,
        })),
    ];
}
