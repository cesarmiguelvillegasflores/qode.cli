import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { consumoDeSesion } from "../../shared/consumption.ts";
import type { ConsumoDeSesion } from "../../shared/consumption.ts";
import { primerMensajeDe, tituloDeSesion } from "../../shared/session.ts";

// Lo que se hizo en la sesión, también antes de retomarla.
export interface Actividad {
    // Su nombre o, si no tiene, el primer mensaje del usuario.
    titulo?: string | undefined;
    mensajes: number;
    herramientas: number;
    consumo: ConsumoDeSesion;
}

// undefined si no hubo conversación: no hay nada que resumir.
export function leerActividad(
    entradas: readonly SessionEntry[],
    nombre: string | undefined,
): Actividad | undefined {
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
        } else if (message.role === "assistant") {
            respuestas++;
            herramientas += message.content.filter(({ type }) => type === "toolCall").length;
        }
    }
    return mensajes + respuestas === 0
        ? undefined
        : {
              titulo: tituloDeSesion(nombre, primerMensajeDe(entradas) ?? "") || undefined,
              mensajes,
              herramientas,
              consumo: consumoDeSesion(entradas),
          };
}
