// Turns a pixel map ("#" filled, any other character empty) into lines of text with half
// blocks: one pixel per column and two rows per line. A cell is twice as tall as it is wide, so
// each pixel stays square.

const filled = (map: string[], x: number, y: number) => map[y]?.[x] === "#";

function widthOf(map: string[]) {
    return Math.max(0, ...map.map((row) => row.length));
}

export function toHalves(map: string[]) {
    const width = widthOf(map);
    const lines: string[] = [];
    for (let y = 0; y < map.length; y += 2) {
        let line = "";
        for (let x = 0; x < width; x++) {
            const up = filled(map, x, y);
            const down = filled(map, x, y + 1);
            line += up && down ? "█" : up ? "▀" : down ? "▄" : " ";
        }
        lines.push(line);
    }
    return lines;
}
