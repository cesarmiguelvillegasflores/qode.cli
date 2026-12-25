import type { SessionInfo, Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { INTERIOR } from "./caja.ts";
import { aLosLados } from "./lista.ts";
import type { Lista } from "./lista.ts";
import { textos } from "./textos.ts";

export interface Sesion {
    id: string;
    titulo: string;
    // El título es el que le puso el usuario, no su primer mensaje.
    conNombre: boolean;
    modificada: number;
    actual: boolean;
}

// Lo que se puede elegir además de una sesión.
export const NUEVA = "new";
export const VER_TODAS = "all";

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

// Solo lo que se enseña: Pi da también todo el texto de cada conversación.
export function resumir(sesiones: readonly SessionInfo[], actual: string | undefined): Sesion[] {
    return sesiones
        .filter(({ messageCount, id }) => messageCount > 0 || id === actual)
        .map(({ id, name, firstMessage, modified }) => ({
            id,
            titulo: (name ?? firstMessage.slice(0, 200)).replace(/\s+/g, " ").trim(),
            conNombre: name !== undefined,
            modificada: modified.getTime(),
            actual: id === actual,
        }));
}

export function listaDeSesiones(
    sesiones: readonly Sesion[] | undefined,
    ahora: number,
    theme: Theme,
): Lista {
    const t = textos();
    return {
        arriba: [{ id: NUEVA, linea: theme.fg("accent", `+ ${t.nuevaSesion}`) }],
        medio: (sesiones ?? []).map(({ id, titulo, conNombre, modificada, actual }) => {
            const cuando = antiguedad(modificada, ahora);
            const texto = recortar(
                escaparLinea(titulo) || t.sinMensajes,
                INTERIOR - 2 - visibleWidth(cuando) - 2,
                "final",
            );
            const marca = actual ? theme.fg("success", "●") : " ";
            const pintado = theme.fg(actual ? "accent" : conNombre ? "text" : "muted", texto);
            return { id, linea: aLosLados(`${marca} ${pintado}`, theme.fg("dim", cuando)) };
        }),
        abajo: [{ id: VER_TODAS, linea: theme.fg("dim", sesiones ? t.verTodas : t.leyendo) }],
    };
}
