import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { textos } from "./texts.ts";

// /clear hace lo mismo que /new de Pi: empieza una sesión vacía y la anterior
// sigue guardada, así que se recupera con /resume.
export function limpiar(pi: ExtensionAPI) {
    function registrar() {
        pi.registerCommand("clear", {
            description: textos().descripcion,
            handler: async (_argumentos, ctx) => {
                await ctx.newSession({
                    // El ctx de la sesión anterior ya no vale tras el cambio.
                    withSession: async (nuevo) => {
                        nuevo.ui.notify(textos().listo, "info");
                    },
                });
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
