import type { SessionInfo } from "@earendil-works/pi-coding-agent";
import { tituloDeSesion } from "../../shared/session.ts";
import { textos } from "./texts.ts";

export interface Sesion {
    id: string;
    ruta: string;
    // El que le puso el usuario. Sin él, el título es su primer mensaje.
    nombre?: string;
    primerMensaje: string;
    modificada: number;
    actual: boolean;
}

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;

/** «ahora», «5m», «2h», «3d» o «6w»: hace cuánto fue. */
export function antiguedad(fecha: number, ahora: number) {
    const hace = ahora - fecha;
    if (hace < MINUTO) return textos().ahora;
    if (hace < HORA) return `${Math.floor(hace / MINUTO)}m`;
    if (hace < DIA) return `${Math.floor(hace / HORA)}h`;
    if (hace < 14 * DIA) return `${Math.floor(hace / DIA)}d`;
    return `${Math.floor(hace / (7 * DIA))}w`;
}

/**
 * Solo lo que se enseña: Pi da también todo el texto de cada conversación. La
 * actual va primero, y está aunque Pi aún no la haya guardado (lo hace con la
 * primera respuesta).
 */
export function resumir(guardadas: readonly SessionInfo[], actual: Omit<Sesion, "actual" | "modificada">, ahora: number): Sesion[] {
    const suya = guardadas.find(({ id }) => id === actual.id);
    return [
        { ...actual, modificada: suya?.modified.getTime() ?? ahora, actual: true },
        ...guardadas
            .filter(({ messageCount, id }) => messageCount > 0 && id !== actual.id)
            .map(({ id, path, name, firstMessage, modified }) => ({
                id,
                ruta: path,
                ...(name !== undefined && { nombre: name }),
                primerMensaje: tituloDeSesion(undefined, firstMessage),
                modificada: modified.getTime(),
                actual: false,
            })),
    ];
}
