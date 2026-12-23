import { keyText } from "@earendil-works/pi-coding-agent";
import type {
    ExtensionAPI,
    ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { abreviarCarpeta, modeloReal } from "../../comun/sesion.ts";
import { dibujarTarjeta } from "./tarjeta.ts";
import type { Atajo, Datos } from "./tarjeta.ts";

// Las teclas salen de la configuración de Pi, que el usuario puede cambiar.
function leerAtajos(): Atajo[] {
    return [
        { tecla: "/", accion: "commands" },
        { tecla: keyText("app.interrupt"), accion: "stop" },
        { tecla: keyText("app.model.select"), accion: "model" },
        { tecla: keyText("app.exit"), accion: "exit" },
    ].filter(({ tecla }) => tecla !== "");
}

export function inicio(version: string) {
    return (pi: ExtensionAPI) => {
        let datos: Omit<Datos, "atajos"> = { version, carpeta: "" };
        let redibujar = () => {};

        function leerModelo(ctx: ExtensionContext) {
            const model = modeloReal(ctx);
            datos.proveedor =
                model && ctx.modelRegistry.getProviderDisplayName(model.provider);
            datos.modelo =
                model && model.reasoning
                    ? `${model.id} · ${pi.getThinkingLevel()}`
                    : model?.id;
            redibujar();
        }

        async function leerRama(carpeta: string) {
            try {
                const { code, stdout } = await pi.exec(
                    "git",
                    ["branch", "--show-current"],
                    { cwd: carpeta, timeout: 2000 },
                );
                datos.rama = code === 0 ? stdout.trim() : undefined;
                redibujar();
            } catch {
                // Sin git no se muestra la rama.
            }
        }

        pi.on("session_start", (_e, ctx) => {
            if (ctx.mode !== "tui") {
                return;
            }

            datos = { version, carpeta: abreviarCarpeta(ctx.cwd) };
            leerModelo(ctx);
            ctx.ui.setHeader((tui, theme) => {
                redibujar = () => tui.requestRender();
                return {
                    // La primera fila queda bajo la barra superior.
                    render: (ancho) => [
                        "",
                        ...dibujarTarjeta(
                            { ...datos, atajos: leerAtajos() },
                            ancho,
                            (color, texto) => theme.fg(color, texto),
                        ),
                    ],
                    invalidate() {},
                };
            });
            // Sin esperar: git no debe retrasar el arranque.
            void leerRama(ctx.cwd);
        });

        pi.on("model_select", (_e, ctx) => leerModelo(ctx));
        pi.on("thinking_level_select", (_e, ctx) => leerModelo(ctx));
    };
}
