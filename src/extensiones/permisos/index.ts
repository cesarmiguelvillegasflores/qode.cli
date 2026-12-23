import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { crearSolicitud } from "./solicitud.ts";

const UNA_VEZ = "Allow once";
const SESION = "Allow for this session";
const BLOQUEAR = "Block";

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
                reason: `${e.toolName} needs the user's permission and there is no interface to ask for it`,
            };
        }

        const grupo = GRUPOS.get(e.toolName) ?? e.toolName;
        const { pregunta, detalle, siempre } = crearSolicitud(e, ctx.cwd);

        if (!siempre && permitidos.has(grupo)) {
            return;
        }

        const respuesta = await ctx.ui.select(
            `${pregunta}\n\n${detalle}`,
            siempre ? [UNA_VEZ, BLOQUEAR] : [UNA_VEZ, SESION, BLOQUEAR],
            {
                blockedKind: "permission",
                ...(ctx.signal && { signal: ctx.signal }),
            },
        );

        if (respuesta === SESION) {
            permitidos.add(grupo);
        } else if (respuesta !== UNA_VEZ) {
            // Incluye Esc y la cancelación de la petición.
            return { block: true, reason: "The user did not allow it" };
        }
    });
}
