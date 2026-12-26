// Lo que se puede elegir en un menú.
export interface Elemento {
    grupo: string;
    titulo: string;
    // Texto secundario, detrás del título.
    detalle?: string;
}

export type Fila<T extends Elemento> =
    | { tipo: "vacia" }
    | { tipo: "grupo"; texto: string }
    // `indice` es la posición del elemento en la lista.
    | { tipo: "elemento"; elemento: T; indice: number };

// Una fila por elemento, con el título de cada grupo encima y una línea vacía
// entre grupos. Al buscar no hay grupos: manda el orden de los resultados.
export function crearFilas<T extends Elemento>(elementos: T[], conGrupos: boolean): Fila<T>[] {
    return elementos.flatMap((elemento, indice): Fila<T>[] => {
        const fila: Fila<T> = { tipo: "elemento", elemento, indice };
        if (!conGrupos || elemento.grupo === elementos[indice - 1]?.grupo) {
            return [fila];
        }
        const grupo: Fila<T> = { tipo: "grupo", texto: elemento.grupo };
        return indice === 0 ? [grupo, fila] : [{ tipo: "vacia" }, grupo, fila];
    });
}

// La primera fila visible: se desplaza lo mínimo desde `desde` para mostrar el
// elemento elegido y, si es el primero de su grupo, también el título.
export function desplazar(
    filas: readonly { tipo: string; indice?: number }[],
    elegido: number,
    desde: number,
    alto: number,
) {
    const posicion = filas.findIndex((fila) => fila.tipo === "elemento" && fila.indice === elegido);
    const primera = filas[posicion - 1]?.tipo === "grupo" && alto > 1 ? posicion - 1 : posicion;
    const inicio = Math.max(Math.min(desde, primera), posicion - alto + 1);
    return Math.max(0, Math.min(inicio, filas.length - alto));
}
