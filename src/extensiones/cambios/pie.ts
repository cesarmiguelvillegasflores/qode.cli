import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { recortar } from "../../comun/texto.ts";
import { aLosLados } from "./linea.ts";

export type Accion = "editar" | "enElSuyo" | "explicar" | "lazygit";

export interface Boton {
    accion: Accion;
    // La tecla y lo que hace.
    texto: string;
}

// Dónde quedó un botón, en columnas del pie; `hasta` no entra.
export interface BotonPuesto {
    accion: Accion;
    desde: number;
    hasta: number;
}

/** Los botones que quepan, la ayuda recortada y, a la derecha, la posición. */
export function dibujarPie(
    theme: Theme,
    botones: readonly Boton[],
    ayuda: string,
    posicion: string,
    ancho: number,
): { linea: string; puestos: BotonPuesto[] } {
    const puestos: BotonPuesto[] = [];
    let linea = "";
    let ocupado = 0;
    for (const { accion, texto } of botones) {
        const boton = ` ${texto} `;
        const hasta = ocupado + visibleWidth(boton);
        if (hasta + posicion.length + 2 > ancho) {
            break;
        }
        puestos.push({ accion, desde: ocupado, hasta });
        linea += `${theme.bg("selectedBg", theme.fg("accent", theme.bold(boton)))} `;
        ocupado = hasta + 1;
    }
    if (ocupado > 0) {
        linea += " ";
        ocupado++;
    }
    const sitio = Math.max(0, ancho - posicion.length - 2 - ocupado);
    return {
        linea: aLosLados(linea + theme.fg("dim", recortar(ayuda, sitio, "final")), theme.fg("dim", posicion), ancho),
        puestos,
    };
}
