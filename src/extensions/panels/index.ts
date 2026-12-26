import {
    ExtensionEditorComponent,
    ExtensionInputComponent,
    ExtensionSelectorComponent,
    ModelSelectorComponent,
    SessionSelectorComponent,
    SettingsSelectorComponent,
    TreeSelectorComponent,
    UserMessageSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component, EditorComponent, TUI } from "@earendil-works/pi-tui";
import { desplazamientoX } from "../../shared/side.ts";
import { buscarContenedor, buscarDocumento, obtenerTui } from "../../shared/tui.ts";
import { EVENTO_ZONAS, claveDeZonas } from "../../shared/zones.ts";
import type { AvisoZonas, Zona } from "../../shared/zones.ts";
import { transparentar } from "../../shared/transparency.ts";
import { desviar } from "./container.ts";
import { Panel } from "./panel.ts";
import { acotar } from "./question.ts";
import { textos } from "./texts.ts";

const ANCHO = 78;
// Para los que muestran conversaciones.
const ANCHO_AMPLIO = 102;

const esAmplio = (menu: Component) =>
    menu instanceof SessionSelectorComponent ||
    menu instanceof TreeSelectorComponent ||
    menu instanceof UserMessageSelectorComponent;

const esPregunta = (menu: Component): menu is Container =>
    menu instanceof ExtensionSelectorComponent ||
    menu instanceof ExtensionInputComponent ||
    menu instanceof ExtensionEditorComponent;

// Lo que se deja ver de la conversación encima de una pregunta, con la barra de arriba.
const FILAS_ENCIMA = 4;

// Las filas que quedan para una pregunta: lo demás de abajo se sigue viendo.
function altoParaPreguntar(tui: TUI, contenedor: Container) {
    const documento = buscarDocumento(tui);
    const { rows, columns } = tui.terminal;
    const ocupadas = tui.children
        .filter((hijo) => hijo !== contenedor && hijo !== documento)
        .reduce((total, hijo) => total + hijo.render(columns).length, 0);
    return Math.max(1, rows - ocupadas - FILAS_ENCIMA);
}

function tituloDe(menu: Component) {
    if (menu instanceof SettingsSelectorComponent) {
        return textos().ajustes;
    }
    return menu instanceof ModelSelectorComponent ? textos().cambiarModelo : undefined;
}

// Los menús de Pi y de las demás extensiones (/settings, /model, /theme…) en
// un panel centrado como el de comandos, en vez de en el sitio del editor. El
// panel lleva el borde del color del editor.
export function paneles(pi: ExtensionAPI) {
    let deshacer = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        // Fuera del borde de los paneles se ve la conversación.
        transparentar(tui);
        const contenedor = buscarContenedor(tui);
        if (!contenedor) {
            return;
        }
        const abrir = (menu: Component, editor: EditorComponent) => {
            // Lo que se pregunta mientras el agente trabaja, como los permisos,
            // se queda abajo: el panel taparía el cambio que se va a aprobar.
            if (esPregunta(menu) && !ctx.isIdle()) {
                acotar(menu, {
                    alto: () => altoParaPreguntar(tui, contenedor),
                    tema: () => ctx.ui.theme,
                });
                return undefined;
            }
            const panel = new Panel({
                menu,
                titulo: tituloDe(menu),
                // El aviso de /reload es un contenedor sin más.
                seCierra: menu.constructor !== Container,
                tema: () => ctx.ui.theme,
                borde: (texto) => editor.borderColor?.(texto) ?? texto,
                filasTerminal: () => tui.terminal.rows,
            });
            const ancho = esAmplio(menu) ? ANCHO_AMPLIO : ANCHO;
            // Dónde queda el panel, para que la ayuda se ponga a su lado. Pi
            // lo sabe después de dibujarlo.
            let cerrado = false;
            let avisada = "";
            const avisar = (zonas: Zona[]) => {
                const clave = claveDeZonas(zonas);
                if (clave !== avisada) {
                    avisada = clave;
                    pi.events.emit(EVENTO_ZONAS, { origen: "menu", zonas } satisfies AvisoZonas);
                }
            };
            const dibujar = panel.render.bind(panel);
            panel.render = (anchoDibujo: number) => {
                const lineas = dibujar(anchoDibujo);
                queueMicrotask(() => {
                    const caja = overlay.getBounds();
                    if (caja && !cerrado) {
                        avisar([{ id: "menu", fila: caja.row, col: caja.col, ancho: caja.width, alto: caja.height }]);
                    }
                });
                return lineas;
            };
            const overlay = tui.showOverlay(panel, {
                anchor: "center",
                width: ancho,
                // Durante una lección de la ayuda, null va a su izquierda.
                offsetX: desplazamientoX(ancho, tui.terminal.columns),
                nonCapturing: true,
            });
            return () => {
                cerrado = true;
                overlay.hide();
                avisar([]);
            };
        };
        deshacer = desviar(contenedor, abrir);
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
    });
}
