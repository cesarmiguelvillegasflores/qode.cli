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
import type { Component } from "@earendil-works/pi-tui";
import { obtenerTui } from "../../comun/tui.ts";
import { buscarContenedor, desviar } from "./contenedor.ts";
import { Panel } from "./panel.ts";

const ANCHO = 76;
// Para los que muestran conversaciones.
const ANCHO_AMPLIO = 100;

const esAmplio = (menu: Component) =>
    menu instanceof SessionSelectorComponent ||
    menu instanceof TreeSelectorComponent ||
    menu instanceof UserMessageSelectorComponent;

const esPregunta = (menu: Component) =>
    menu instanceof ExtensionSelectorComponent ||
    menu instanceof ExtensionInputComponent ||
    menu instanceof ExtensionEditorComponent;

function tituloDe(menu: Component) {
    if (menu instanceof SettingsSelectorComponent) {
        return "Settings";
    }
    return menu instanceof ModelSelectorComponent ? "Switch model" : undefined;
}

// Los menús de Pi y de las demás extensiones (/settings, /model, /theme…) en
// un panel centrado como el de comandos, en vez de en el sitio del editor.
export function paneles(pi: ExtensionAPI) {
    let deshacer = () => {};

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        const contenedor = buscarContenedor(tui);
        if (!contenedor) {
            return;
        }
        deshacer = desviar(contenedor, (menu) => {
            // Lo que se pregunta mientras el agente trabaja, como los permisos,
            // se queda abajo: el panel taparía el cambio que se va a aprobar.
            if (esPregunta(menu) && !ctx.isIdle()) {
                return undefined;
            }
            const panel = new Panel({
                menu,
                titulo: tituloDe(menu),
                // El aviso de /reload es un contenedor sin más.
                seCierra: menu.constructor !== Container,
                tema: () => ctx.ui.theme,
                filasTerminal: () => tui.terminal.rows,
            });
            const overlay = tui.showOverlay(panel, {
                anchor: "center",
                width: esAmplio(menu) ? ANCHO_AMPLIO : ANCHO,
                nonCapturing: true,
            });
            return () => overlay.hide();
        });
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
    });
}
