import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type {
    ExtensionFactory,
    ToolCallEvent,
} from "@earendil-works/pi-coding-agent";
import { esPeligroso } from "./peligrosos.ts";

export type Respuesta = "una-vez" | "sesion" | "no";

export type Confirmar = (
    pregunta: string,
    signal?: AbortSignal,
) => Promise<Respuesta>;

const SIN_CONFIRMACION = new Set(["read", "grep", "find", "ls"]);

// Las herramientas de un mismo grupo comparten la respuesta "a"; las que no
// aparecen aquí forman cada una su propio grupo.
const GRUPOS = new Map([
    ["write", "archivos"],
    ["edit", "archivos"],
]);

// Evita que secuencias ANSI o caracteres bidireccionales oculten o falseen
// en la terminal lo que el usuario está aprobando.
export function escapar(texto: string) {
    return texto.replace(/[\p{Cc}\p{Bidi_Control}]/gu, (c) =>
        c === "\n" || c === "\t"
            ? c
            : `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
}

function conPrefijo(prefijo: string, texto: string) {
    return escapar(texto)
        .split("\n")
        .map((linea) => prefijo + linea)
        .join("\n");
}

function mostrar(e: ToolCallEvent) {
    if (isToolCallEventType("write", e)) {
        console.log(`write ${escapar(e.input.path)}`);
        console.log(escapar(e.input.content));
    } else if (isToolCallEventType("edit", e)) {
        console.log(`edit ${escapar(e.input.path)}`);
        for (const { oldText, newText } of e.input.edits) {
            console.log(conPrefijo("- ", oldText));
            console.log(conPrefijo("+ ", newText));
        }
    } else if (isToolCallEventType("bash", e)) {
        console.log(`$ ${escapar(e.input.command)}`);
    } else {
        console.log(escapar(JSON.stringify(e.input, null, 2)));
    }
}

export function permisos(confirmar: Confirmar): ExtensionFactory {
    const permitidos = new Set<string>();

    return (pi) => {
        pi.on("tool_call", async (e, ctx) => {
            if (SIN_CONFIRMACION.has(e.toolName)) {
                return;
            }

            mostrar(e);

            const grupo = GRUPOS.get(e.toolName) ?? e.toolName;
            const peligroso =
                isToolCallEventType("bash", e) && esPeligroso(e.input.command);

            if (peligroso) {
                console.log("Dangerous command: always asks, even after (a)");
            } else if (permitidos.has(grupo)) {
                return;
            }

            const respuesta = await confirmar("Allow? (y/n/a) ", ctx.signal);

            if (respuesta === "no") {
                return { block: true, reason: "The user did not allow it" };
            }

            if (respuesta === "sesion") {
                permitidos.add(grupo);
            }
        });
    };
}
