import type { Panel } from "./panels.ts";

export interface Request {
    panel: Panel;
    // The rows it can take, with its borders, from fewest to most.
    elevations: readonly number[];
    // Those worth giving it before another grows more.
    comfortable: number;
}

/**
 * How many rows each panel has. Those that do not fit even at their minimum height, counting
 * from top to bottom, are missing from the result: that only happens with fewer rows than
 * `hasRoom()` requires.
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
    // First, all comfortable; then, what is left over, from top to bottom.
    fitting.forEach((request) => grow(request, request.comfortable));
    fitting.forEach((request) => grow(request, Infinity));
    return heights;
}
