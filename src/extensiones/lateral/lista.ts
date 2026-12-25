import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { INTERIOR } from "./caja.ts";
import type { Linea } from "./caja.ts";

// Una fila que se puede elegir con un clic o con el teclado.
export interface Opcion {
    id: string;
    linea: Linea;
}

export interface Lista {
    // Siempre a la vista, encima y debajo de las que se desplazan.
    arriba: readonly Opcion[];
    medio: readonly Opcion[];
    abajo: readonly Opcion[];
    // Lo que dice cuando no hay nada que elegir.
    vacia?: Linea;
}

const todas = ({ arriba, medio, abajo }: Lista) => [...arriba, ...medio, ...abajo];

export const filasDe = (lista: Lista) => todas(lista).length || 1;

/** La opción que hay a `pasos` de la elegida, sin salirse de la lista. */
export function mover(lista: Lista, elegida: string | undefined, pasos: number): string | undefined {
    const opciones = todas(lista);
    const actual = opciones.findIndex(({ id }) => id === elegida);
    const indice = actual < 0 ? 0 : actual + pasos;
    return opciones[Math.max(0, Math.min(indice, opciones.length - 1))]?.id;
}

/** La elegida, o la primera si ya no está. */
export function vigente(lista: Lista, elegida: string | undefined): string | undefined {
    const opciones = todas(lista);
    return (opciones.find(({ id }) => id === elegida) ?? opciones[0])?.id;
}

/**
 * Las opciones que caben en `alto` filas, con la elegida entre ellas y resaltada.
 */
export function dibujarLista(lista: Lista, alto: number, elegida: string | undefined, theme: Theme) {
    const { arriba, medio, abajo, vacia } = lista;
    if (vacia !== undefined && todas(lista).length === 0) {
        return { lineas: [vacia].slice(0, Math.max(0, alto)), ids: [] };
    }
    const sitio = Math.max(0, alto - arriba.length - abajo.length);
    const indice = medio.findIndex(({ id }) => id === elegida);
    // La elegida, en el centro mientras haya más por los dos lados.
    const desde = Math.max(0, Math.min(indice - Math.floor(sitio / 2), medio.length - sitio));
    const visibles = [...arriba, ...medio.slice(desde, desde + sitio), ...abajo].slice(0, Math.max(0, alto));
    return {
        lineas: visibles.map(({ id, linea }) =>
            id === elegida
                ? theme.bg("selectedBg", linea + " ".repeat(Math.max(0, INTERIOR - visibleWidth(linea))))
                : linea,
        ),
        ids: visibles.map(({ id }) => id),
    };
}

/** Un texto a cada lado de la fila; el de la izquierda ya tiene que caber. */
export function aLosLados(izquierda: Linea, derecha: Linea): Linea {
    const hueco = INTERIOR - visibleWidth(izquierda) - visibleWidth(derecha);
    return izquierda + " ".repeat(Math.max(0, hueco)) + derecha;
}
