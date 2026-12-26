import type { Panel } from "./panels.ts";

export interface Request {
    panel: Panel;
    // Las filas que puede ocupar, con sus bordes, de menos a más.
    elevations: readonly number[];
    // Las que conviene darle antes de que otro crezca más.
    comfortable: number;
}

/**
 * Cuántas filas tiene cada panel. Los que no caben ni en su altura mínima, contando
 * de arriba abajo, faltan en el resultado: solo pasa con menos filas que las que
 * exige `hayHueco()`.
 */
export function share(requests: readonly Request[], height: number): Map<Panel, number> {
    let isFree = height;
    const fitting = requests.filter(({ elevations }) => {
        const rows = elevations[0]!;
        if (rows > isFree) {
            return false;
        }
        isFree -= rows;
        return true;
    });
    const heights = new Map(fitting.map(({ panel, elevations }) => [panel, elevations[0]!]));
    const grow = ({ panel, elevations }: Request, upTo: number) => {
        const current = heights.get(panel)!;
        const larger = elevations.findLast((rows) => rows <= upTo && rows - current <= isFree) ?? current;
        if (larger > current) {
            isFree -= larger - current;
            heights.set(panel, larger);
        }
    };
    // Primero, todos cómodos; después, lo que sobra, de arriba abajo.
    fitting.forEach((request) => grow(request, request.comfortable));
    fitting.forEach((request) => grow(request, Infinity));
    return heights;
}
