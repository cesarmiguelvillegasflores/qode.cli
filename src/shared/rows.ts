// What can be chosen in a menu.
export interface Item {
    group: string;
    title: string;
    // Secondary text, after the title.
    detail?: string;
}

export type Row<T extends Item> =
    | { kind: "empty" }
    | { kind: "group"; text: string }
    // `index` is the item's position in the list.
    | { kind: "item"; item: T; index: number };

// One row per item, with each group's title above and an empty line between groups. When
// searching there are no groups: the order of the results rules.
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

// The first visible row: it scrolls the least from `from` to show the chosen item and, if it is
// the first of its group, the title too.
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
