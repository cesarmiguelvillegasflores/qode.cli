import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type {
    ExtensionAPI,
    ToolCallEvent,
} from "@earendil-works/pi-coding-agent";
import { esPeligroso } from "./peligrosos.ts";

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

// Evita que secuencias ANSI o caracteres bidireccionales oculten o falseen
// en la terminal lo que el usuario está aprobando.
function escapar(texto: string) {
    return texto.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) =>
        c === "\n" || c === "\t"
            ? c
            : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

// Pi ya dibuja el contenido de write y el diff de edit encima del diálogo.
function describir(e: ToolCallEvent) {
    if (isToolCallEventType("write", e) || isToolCallEventType("edit", e)) {
        return escapar(e.input.path);
    }
    if (isToolCallEventType("bash", e)) {
        return `$ ${escapar(e.input.command)}`;
    }
    return escapar(JSON.stringify(e.input, null, 2));
}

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
        const peligroso =
            isToolCallEventType("bash", e) && esPeligroso(e.input.command);

        if (!peligroso && permitidos.has(grupo)) {
            return;
        }

        const pregunta = peligroso
            ? "Allow dangerous command? (always asks)"
            : `Allow ${escapar(e.toolName)}?`;
        const opciones = peligroso
            ? [UNA_VEZ, BLOQUEAR]
            : [UNA_VEZ, SESION, BLOQUEAR];

        const respuesta = await ctx.ui.select(
            `${pregunta}\n\n${describir(e)}`,
            opciones,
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
