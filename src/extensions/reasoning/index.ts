import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, matchesKey } from "@earendil-works/pi-tui";
import { TECLA_MAS_RAZONAMIENTO, TECLA_MENOS_RAZONAMIENTO } from "../../shared/shortcuts.ts";
import { modeloReal } from "../../shared/model.ts";
import { escaparLinea } from "../../shared/text.ts";
import { componenteConFoco, esEditor, obtenerTui } from "../../shared/tui.ts";
import { moverNivel } from "./levels.ts";
import type { Direccion } from "./levels.ts";
import { textos } from "./texts.ts";

// Shift+↑ y Shift+↓ suben y bajan cuánto piensa el modelo. El nivel se ve en la
// barra superior, que lo cambia al momento.
export function razonamiento(pi: ExtensionAPI) {
    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        const tui = obtenerTui(ctx);
        // No con `registerShortcut()`: `liberarTeclas()` pone estas teclas en la
        // acción de Pi que recorre los niveles, y Pi rechazaría el atajo.
        ctx.ui.onTerminalInput((datos) => {
            const direccion = direccionDe(datos);
            // En los menús las teclas son suyas.
            if (!direccion || isKeyRelease(datos) || !esEditor(componenteConFoco(tui))) {
                return undefined;
            }
            const modelo = modeloReal(ctx);
            if (modelo?.reasoning) {
                moverNivel(pi, direccion);
            } else {
                const t = textos();
                ctx.ui.notify(modelo ? t.sinNiveles(escaparLinea(modelo.id)) : t.sinModelo, "info");
            }
            return { consume: true };
        });
    });
}

function direccionDe(datos: string): Direccion | undefined {
    if (matchesKey(datos, TECLA_MAS_RAZONAMIENTO)) {
        return 1;
    }
    return matchesKey(datos, TECLA_MENOS_RAZONAMIENTO) ? -1 : undefined;
}
