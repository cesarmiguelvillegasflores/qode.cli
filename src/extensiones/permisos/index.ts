import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MODO_INICIAL, modoActual } from "../../comun/modo.ts";
import { EVENTO_PERMISO } from "../../comun/permiso.ts";
import type { AvisoPermiso } from "../../comun/permiso.ts";
import { decidir } from "./decision.ts";
import { ocultarSensibles } from "./sensibles.ts";
import { crearSolicitud } from "./solicitud.ts";
import { textos } from "./textos.ts";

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
        const { clase, pregunta, detalle } = crearSolicitud(e, ctx.cwd);
        // Sin interfaz no se puede cambiar de modo ni preguntar.
        const decision = decidir(clase, ctx.hasUI ? modoActual() : MODO_INICIAL);

        if (decision === "permitir") {
            return;
        }
        if (!ctx.hasUI) {
            return {
                block: true,
                reason: textos().sinInterfaz(e.toolName),
            };
        }
        if (decision === "bloquear") {
            return { block: true, reason: textos().enPlan };
        }

        const grupo = GRUPOS.get(e.toolName) ?? e.toolName;
        const siempre = decision === "preguntar-siempre";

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

    // Buscar es libre, pero no es otra forma de leer un .env sin permiso. Si el
    // usuario permitió buscar justo en él, se deja como está.
    pi.on("tool_result", (e, ctx) => {
        if (e.toolName !== "grep" || crearSolicitud(e, ctx.cwd).clase === "claves") {
            return;
        }
        const archivos = new Set<string>();
        const content = e.content.map((parte) => {
            const limpio = parte.type === "text" ? ocultarSensibles(parte.text) : undefined;
            limpio?.archivos.forEach((archivo) => archivos.add(archivo));
            return limpio ? { type: "text" as const, text: limpio.texto } : parte;
        });
        if (archivos.size > 0) {
            content.push({ type: "text", text: textos().ocultas([...archivos].join(", ")) });
            return { content };
        }
    });
}
