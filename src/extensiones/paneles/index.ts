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
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { obtenerTui } from "../../comun/tui.ts";
import { afinarBorde } from "./borde.ts";
import { buscarContenedor, desviar } from "./contenedor.ts";
import { Panel } from "./panel.ts";
import { textos } from "./textos.ts";

const ANCHO = 78;
// Para los que muestran conversaciones.
const ANCHO_AMPLIO = 102;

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
        return textos().ajustes;
    }
    return menu instanceof ModelSelectorComponent ? textos().cambiarModelo : undefined;
}

// Los menús de Pi y de las demás extensiones (/settings, /model, /theme…) en
// un panel centrado como el de comandos, en vez de en el sitio del editor. El
// panel lleva el mismo borde que el editor, que aquí se afina.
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
        const afinados = new Map<EditorComponent, () => void>();
        const afinar = (editor: EditorComponent) => {
            if (!afinados.has(editor)) {
                afinados.set(editor, afinarBorde(editor, () => ctx.ui.theme));
            }
        };
        const abrir = (menu: Component, editor: EditorComponent) => {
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
                borde: (texto) => editor.borderColor?.(texto) ?? texto,
                filasTerminal: () => tui.terminal.rows,
            });
            const overlay = tui.showOverlay(panel, {
                anchor: "center",
                width: esAmplio(menu) ? ANCHO_AMPLIO : ANCHO,
                nonCapturing: true,
            });
            return () => overlay.hide();
        };
        const quitarDesvio = desviar(contenedor, abrir, afinar);
        deshacer = () => {
            quitarDesvio();
            for (const restaurar of afinados.values()) {
                restaurar();
            }
        };
    });

    pi.on("session_shutdown", () => {
        deshacer();
        deshacer = () => {};
    });
}
