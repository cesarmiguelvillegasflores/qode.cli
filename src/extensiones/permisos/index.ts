import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_PERMISO } from "../../comun/permiso.ts";
import type { AvisoPermiso } from "../../comun/permiso.ts";
import { crearSolicitud } from "./solicitud.ts";
import { textos } from "./textos.ts";

const SIN_CONFIRMACION = new Set(["read", "grep", "find", "ls"]);

// Las herramientas de un mismo grupo comparten el permiso de sesión; las que no
// aparecen aquí forman cada una su propio grupo.
const GRUPOS = new Map([
    ["write", "archivos"],
    ["edit", "archivos"],
]);

export function permisos(pi: ExtensionAPI) {
    // Pi vuelve a ejecutar esta función con /new, /resume, /fork y /reload, así
    // que los permisos de sesión no pasan de una sesión a otra.
    const permitidos = new Set<string>();

    pi.on("tool_call", async (e, ctx) => {
        if (SIN_CONFIRMACION.has(e.toolName)) {
            return;
        }

        if (!ctx.hasUI) {
            return {
                block: true,
                reason: textos().sinInterfaz(e.toolName),
            };
        }

        const grupo = GRUPOS.get(e.toolName) ?? e.toolName;
        const { pregunta, detalle, siempre } = crearSolicitud(e, ctx.cwd);

        if (!siempre && permitidos.has(grupo)) {
            return;
        }

        // Los mismos para preguntar y para reconocer la respuesta.
        const { unaVez, sesion, bloquear, rechazado } = textos();
        const avisar = (estado: AvisoPermiso["estado"]) =>
            pi.events.emit(EVENTO_PERMISO, { estado, herramienta: e.toolName } satisfies AvisoPermiso);
        avisar("pregunta");
        let respuesta: string | undefined;
        try {
            respuesta = await ctx.ui.select(
                `${pregunta}\n\n${detalle}`,
                siempre ? [unaVez, bloquear] : [unaVez, sesion, bloquear],
                {
                    blockedKind: "permission",
                    ...(ctx.signal && { signal: ctx.signal }),
                },
            );
        } finally {
            avisar("respondida");
        }

        if (respuesta === sesion) {
            permitidos.add(grupo);
        } else if (respuesta !== unaVez) {
            // Incluye Esc y la cancelación de la petición.
            return { block: true, reason: rechazado };
        }
    });
}
