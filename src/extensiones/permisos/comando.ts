// /permissions: las reglas guardadas de este proyecto, para quitar la que se elija.

import type { ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { escaparLinea } from "../../comun/texto.ts";
import { permisosDelProyecto, quitarRegla, rutaDePermisos } from "./guardados.ts";
import { textos } from "./textos.ts";

export async function gestionar(ctx: ExtensionCommandContext) {
    const t = textos().reglas;
    const ruta = rutaDePermisos();
    try {
        const suyo = permisosDelProyecto(ruta, ctx.cwd);
        const reglas = (["allow", "deny"] as const).flatMap((decision) =>
            (["bash", "tools"] as const).flatMap((tipo) =>
                suyo[decision][tipo].map((regla) => ({ decision, tipo, regla })),
            ),
        );
        if (reglas.length === 0) {
            ctx.ui.notify(t.ninguna, "info");
            return;
        }
        // Numeradas, para distinguir dos que se vean igual.
        const opciones = reglas.map(
            ({ decision, regla }, i) => `${i + 1}. ${t[decision]} · ${escaparLinea(regla)}`,
        );
        const elegida = reglas[opciones.indexOf((await ctx.ui.select(t.titulo, opciones)) ?? "")];
        if (elegida) {
            quitarRegla(ruta, ctx.cwd, elegida);
            ctx.ui.notify(t.quitada(escaparLinea(elegida.regla)), "info");
        }
    } catch {
        ctx.ui.notify(t.danado(ruta), "error");
    }
}
