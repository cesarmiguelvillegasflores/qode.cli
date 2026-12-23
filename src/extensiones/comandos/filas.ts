import type { Comando } from "./catalogo.ts";

export type Fila =
    | { tipo: "vacia" }
    | { tipo: "grupo"; texto: string }
    // `indice` es la posición del comando en la lista.
    | { tipo: "comando"; comando: Comando; indice: number };

// Una fila por comando, con el título de cada grupo encima y una línea vacía
// entre grupos. Al buscar no hay grupos: manda el orden de los resultados.
export function crearFilas(comandos: Comando[], conGrupos: boolean): Fila[] {
    return comandos.flatMap((comando, indice): Fila[] => {
        const fila: Fila = { tipo: "comando", comando, indice };
        if (!conGrupos || comando.grupo === comandos[indice - 1]?.grupo) {
            return [fila];
        }
        const grupo: Fila = { tipo: "grupo", texto: comando.grupo };
        return indice === 0 ? [grupo, fila] : [{ tipo: "vacia" }, grupo, fila];
    });
}

// La primera fila visible: se desplaza lo mínimo desde `desde` para mostrar el
// comando elegido y, si es el primero de su grupo, también el título.
export function desplazar(filas: Fila[], elegido: number, desde: number, alto: number) {
    const posicion = filas.findIndex((fila) => fila.tipo === "comando" && fila.indice === elegido);
    const primera = filas[posicion - 1]?.tipo === "grupo" && alto > 1 ? posicion - 1 : posicion;
    const inicio = Math.max(Math.min(desde, primera), posicion - alto + 1);
    return Math.max(0, Math.min(inicio, filas.length - alto));
}
