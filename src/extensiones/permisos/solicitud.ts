import { isToolCallEventType } from "@earendil-works/pi-coding-agent";
import type { ToolCallEvent } from "@earendil-works/pi-coding-agent";
import { esPeligroso } from "./peligrosos.ts";
import { ubicar } from "./rutas.ts";

export interface Solicitud {
    pregunta: string;
    detalle: string;
    // Pregunta aunque haya permiso de sesión, y no ofrece concederlo.
    siempre: boolean;
}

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
function solicitarArchivo(
    herramienta: "write" | "edit",
    ruta: string,
    proyecto: string,
): Solicitud {
    // Si el archivo no existe, edit prueba otras grafías del nombre y podría
    // acabar en uno distinto del que se comprueba aquí.
    const ubicacion = ubicar(ruta, proyecto, {
        debeExistir: herramienta === "edit",
    });
    const detalle = escapar(ruta);

    switch (ubicacion.tipo) {
        case "dentro":
            return { pregunta: `Allow ${herramienta}?`, detalle, siempre: false };
        case "fuera":
            return {
                pregunta: `Allow ${herramienta} outside the project? (always asks)`,
                detalle:
                    ubicacion.destino === ruta
                        ? detalle
                        : `${detalle}\n→ ${escapar(ubicacion.destino)}`,
                siempre: true,
            };
        case "incierta":
            return {
                pregunta: `Allow ${herramienta}? Could not verify that it stays in the project (always asks)`,
                detalle,
                siempre: true,
            };
    }
}

export function crearSolicitud(e: ToolCallEvent, proyecto: string): Solicitud {
    if (isToolCallEventType("write", e)) {
        return solicitarArchivo("write", e.input.path, proyecto);
    }
    if (isToolCallEventType("edit", e)) {
        return solicitarArchivo("edit", e.input.path, proyecto);
    }
    if (isToolCallEventType("bash", e)) {
        const siempre = esPeligroso(e.input.command);
        return {
            pregunta: siempre
                ? "Allow dangerous command? (always asks)"
                : "Allow bash?",
            detalle: `$ ${escapar(e.input.command)}`,
            siempre,
        };
    }
    return {
        pregunta: `Allow ${escapar(e.toolName)}?`,
        detalle: escapar(JSON.stringify(e.input, null, 2)),
        siempre: false,
    };
}
