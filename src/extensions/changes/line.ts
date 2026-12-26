import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { Archivo, TipoCambio } from "../../shared/changes.ts";

// Las letras de git.
const LETRAS: Record<TipoCambio, [letra: string, color: ThemeColor]> = {
    modificado: ["M", "warning"],
    nuevo: ["A", "success"],
    renombrado: ["R", "accent"],
    borrado: ["D", "error"],
};

export function pintarTipo(theme: Theme, { tipo }: Pick<Archivo, "tipo">) {
    const [letra, color] = LETRAS[tipo];
    return theme.fg(color, letra);
}

/** «+3 -1», o nada si no se pueden contar. */
export function pintarCuenta(theme: Theme, { mas, menos, opaco }: Pick<Archivo, "mas" | "menos" | "opaco">) {
    return opaco
        ? ""
        : `${theme.fg("toolDiffAdded", `+${mas}`)} ${theme.fg("toolDiffRemoved", `-${menos}`)}`;
}

/** Un texto a cada lado; el de la derecha se quita si no cabe. */
export function aLosLados(izquierda: string, derecha: string, ancho: number) {
    const hueco = ancho - visibleWidth(izquierda) - visibleWidth(derecha);
    return hueco < 1 ? izquierda : izquierda + " ".repeat(hueco) + derecha;
}

/** El texto, que ya cabe, relleno hasta `ancho`. */
export function ajustar(texto: string, ancho: number) {
    return texto + " ".repeat(Math.max(0, ancho - visibleWidth(texto)));
}
