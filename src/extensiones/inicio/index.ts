import { keyText } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { dibujarTarjeta } from "./tarjeta.ts";
import type { Atajo } from "./tarjeta.ts";

// Filas que ocupan la barra superior y, abajo, el editor (3) y el pie (1) de
// Pi: la pantalla de inicio se centra en las demás.
const FILAS_OCUPADAS = 5;

// Salvo la del menú de comandos, que es de qode, las teclas salen de la
// configuración de Pi, que el usuario puede cambiar.
function leerAtajos(): Atajo[] {
    return [
        { tecla: ATAJO_COMANDOS, accion: "commands" },
        { tecla: keyText("app.interrupt"), accion: "stop" },
        { tecla: keyText("app.model.select"), accion: "model" },
        { tecla: keyText("app.exit"), accion: "exit" },
    ].filter(({ tecla }) => tecla !== "");
}

export function inicio(version: string) {
    return (pi: ExtensionAPI) => {
        pi.on("session_start", (_e, ctx) => {
            if (ctx.mode !== "tui") {
                return;
            }

            ctx.ui.setHeader((tui, theme) => ({
                // La primera fila queda bajo la barra superior.
                render: (ancho) => [
                    "",
                    ...dibujarTarjeta(
                        { version, atajos: leerAtajos() },
                        ancho,
                        tui.terminal.rows - FILAS_OCUPADAS,
                        (color, texto) => theme.fg(color, texto),
                    ),
                ],
                invalidate() {},
            }));
        });
    };
}
