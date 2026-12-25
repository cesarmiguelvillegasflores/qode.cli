import type { Panel } from "./paneles.ts";

export interface Peticion {
    panel: Panel;
    // Las filas que puede ocupar, con sus bordes, de menos a más.
    alturas: readonly number[];
    // Las que conviene darle antes de que otro crezca más.
    comodo: number;
}

// Entre un panel y el siguiente.
export const SEPARACION_FILAS = 1;

/**
 * Cuántas filas tiene cada panel. Los que no caben ni en su altura mínima, contando
 * de arriba abajo, faltan en el resultado: solo pasa con menos filas que las que
 * exige `hayHueco()`.
 */
export function repartir(peticiones: readonly Peticion[], alto: number): Map<Panel, number> {
    let libre = alto + SEPARACION_FILAS;
    const caben = peticiones.filter(({ alturas }) => {
        const filas = alturas[0]! + SEPARACION_FILAS;
        if (filas > libre) {
            return false;
        }
        libre -= filas;
        return true;
    });
    const altos = new Map(caben.map(({ panel, alturas }) => [panel, alturas[0]!]));
    const crecer = ({ panel, alturas }: Peticion, hasta: number) => {
        const actual = altos.get(panel)!;
        const mayor = alturas.findLast((filas) => filas <= hasta && filas - actual <= libre) ?? actual;
        if (mayor > actual) {
            libre -= mayor - actual;
            altos.set(panel, mayor);
        }
    };
    // Primero, todos cómodos; después, lo que sobra, de arriba abajo.
    caben.forEach((peticion) => crecer(peticion, peticion.comodo));
    caben.forEach((peticion) => crecer(peticion, Infinity));
    return altos;
}
