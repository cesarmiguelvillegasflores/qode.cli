import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { texts } from "./texts.ts";

// /clear hace lo mismo que /new de Pi: empieza una sesión vacía y la anterior
// sigue guardada, así que se recupera con /resume.
export function clear(pi: ExtensionAPI) {
    function register() {
        pi.registerCommand("clear", {
            description: texts().description,
            handler: async (_args, ctx) => {
                await ctx.newSession({
                    // El ctx de la sesión anterior ya no vale tras el cambio.
                    withSession: async (added) => {
                        added.ui.notify(texts().ready, "info");
                    },
                });
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
