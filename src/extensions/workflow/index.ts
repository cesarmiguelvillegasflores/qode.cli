import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { rutaDeAjustes } from "../../shared/settings.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { escaparLinea } from "../../shared/text.ts";
import { flujoActivo, guardarFlujo } from "./setting.ts";
import { CARPETA_SKILLS, leerReglas } from "./methodology.ts";
import { textos } from "./texts.ts";

const COMANDO = "qode:workflow";

// La forma de trabajar de qode: unas reglas cortas en el prompt, el detalle en
// skills y /qode:workflow para apagarla.
export function flujo(pi: ExtensionAPI) {
    const ruta = rutaDeAjustes();
    const reglas = leerReglas();

    pi.on("before_agent_start", ({ systemPromptOptions }) => {
        if (flujoActivo(ruta)) {
            systemPromptOptions.sections["workflow"] = reglas;
        }
    });
    // Pi lo pregunta al empezar y con /reload.
    pi.on("resources_discover", () => (flujoActivo(ruta) ? { skillPaths: [CARPETA_SKILLS] } : undefined));

    function cambiar(activo: boolean, ctx: ExtensionCommandContext) {
        try {
            guardarFlujo(ruta, activo);
            ctx.ui.notify(activo ? textos().activado : textos().desactivado, "info");
        } catch (error) {
            const motivo = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(textos().sinGuardar(escaparLinea(motivo)), "error");
        }
    }

    function registrar() {
        pi.registerCommand(COMANDO, {
            description: textos().descripcion,
            handler: async (argumentos, ctx) => {
                const valor = argumentos.trim().toLowerCase();
                const { titulo, activar, desactivar } = textos();
                if (valor === "on" || valor === "off") {
                    cambiar(valor === "on", ctx);
                } else if (valor) {
                    ctx.ui.notify(textos().desconocido(escaparLinea(valor)), "error");
                } else {
                    const respuesta = await ctx.ui.select(titulo, [activar, desactivar]);
                    if (respuesta !== undefined) {
                        cambiar(respuesta === activar, ctx);
                    }
                }
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
