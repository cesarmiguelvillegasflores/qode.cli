// Lo que se puede elegir en un menú.
export interface Item {
    group: string;
    title: string;
    // Texto secundario, detrás del título.
    detail?: string;
}

export type Row<T extends Item> =
    | { kind: "empty" }
    | { kind: "group"; text: string }
    // `indice` es la posición del elemento en la lista.
    | { kind: "item"; item: T; index: number };

// Una fila por elemento, con el título de cada grupo encima y una línea vacía
// entre grupos. Al buscar no hay grupos: manda el orden de los resultados.
export function createRows<T extends Item>(items: T[], withGroups: boolean): Row<T>[] {
    return items.flatMap((item, index): Row<T>[] => {
        const row: Row<T> = { kind: "item", item, index };
        if (!withGroups || item.group === items[index - 1]?.group) {
            return [row];
        }
        const group: Row<T> = { kind: "group", text: item.group };
        return index === 0 ? [group, row] : [{ kind: "empty" }, group, row];
    });
}

// La primera fila visible: se desplaza lo mínimo desde `desde` para mostrar el
// elemento elegido y, si es el primero de su grupo, también el título.
export function scroll(
    rows: readonly { kind: string; index?: number }[],
    picked: number,
    from: number,
    height: number,
) {
    const position = rows.findIndex((row) => row.kind === "item" && row.index === picked);
    const first = rows[position - 1]?.kind === "group" && height > 1 ? position - 1 : position;
    const start = Math.max(Math.min(from, first), position - height + 1);
    return Math.max(0, Math.min(start, rows.length - height));
}
