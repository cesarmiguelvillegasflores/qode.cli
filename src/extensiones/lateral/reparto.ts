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
 * Cuántas filas tiene cada panel. Los que no caben ni en su altura mínima faltan
 * en el resultado; el `preferido` es el primero en tener sitio.
 */
export function repartir(peticiones: readonly Peticion[], alto: number, preferido?: Panel): Map<Panel, number> {
    let libre = alto + SEPARACION_FILAS;
    const caben = new Set<Peticion>();
    const porOrden = [
        ...peticiones.filter(({ panel }) => panel === preferido),
        ...peticiones.filter(({ panel }) => panel !== preferido),
    ];
    for (const peticion of porOrden) {
        const filas = peticion.alturas[0]! + SEPARACION_FILAS;
        if (filas <= libre) {
            libre -= filas;
            caben.add(peticion);
        }
    }
    const altos = new Map(
        peticiones.filter((peticion) => caben.has(peticion)).map(({ panel, alturas }) => [panel, alturas[0]!]),
    );
    const crecer = ({ panel, alturas }: Peticion, hasta: number) => {
        const actual = altos.get(panel)!;
        const mayor = alturas.findLast((filas) => filas <= hasta && filas - actual <= libre) ?? actual;
        if (mayor > actual) {
            libre -= mayor - actual;
            altos.set(panel, mayor);
        }
    };
    // Primero, todos cómodos; después, lo que sobra, de arriba abajo.
    for (const peticion of porOrden.filter((una) => caben.has(una))) {
        crecer(peticion, peticion.comodo);
    }
    for (const peticion of peticiones.filter((una) => caben.has(una))) {
        crecer(peticion, Infinity);
    }
    return altos;
}
