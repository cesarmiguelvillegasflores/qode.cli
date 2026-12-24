import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { consumoDeSesion } from "../../comun/consumo.ts";
import type { ConsumoDeSesion } from "../../comun/consumo.ts";

// Lo que se hizo en la sesión, también antes de retomarla.
export interface Actividad {
    // Su nombre o, si no tiene, el primer mensaje del usuario.
    titulo?: string | undefined;
    mensajes: number;
    herramientas: number;
    consumo: ConsumoDeSesion;
}

type Contenido = string | readonly { type: string; text?: string }[];

function textoDe(contenido: Contenido) {
    const texto =
        typeof contenido === "string"
            ? contenido
            : contenido.map(({ type, text }) => (type === "text" ? (text ?? "") : "")).join(" ");
    return texto.replace(/\s+/g, " ").trim();
}

// undefined si no hubo conversación: no hay nada que resumir.
export function leerActividad(
    entradas: readonly SessionEntry[],
    nombre: string | undefined,
): Actividad | undefined {
    let primero: string | undefined;
    let mensajes = 0;
    let respuestas = 0;
    let herramientas = 0;
    for (const entrada of entradas) {
        if (entrada.type !== "message") {
            continue;
        }
        const { message } = entrada;
        if (message.role === "user") {
            mensajes++;
            // Un mensaje puede ser solo una imagen.
            primero ||= textoDe(message.content);
        } else if (message.role === "assistant") {
            respuestas++;
            herramientas += message.content.filter(({ type }) => type === "toolCall").length;
        }
    }
    return mensajes + respuestas === 0
        ? undefined
        : {
              titulo: nombre || primero || undefined,
              mensajes,
              herramientas,
              consumo: consumoDeSesion(entradas),
          };
}
