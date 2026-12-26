import type { Theme, ThemeColor } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

export interface DiffLine {
    kind: "chunk" | "more" | "less" | "equal" | "notice";
    // La del archivo nuevo o, en las borradas, la del anterior.
    num?: number;
    text: string;
}

export const COLORS: Record<DiffLine["kind"], ThemeColor> = {
    chunk: "accent",
    more: "toolDiffAdded",
    less: "toolDiffRemoved",
    equal: "toolDiffContext",
    notice: "dim",
};

export const BACKGROUNDS: Partial<Record<DiffLine["kind"], Parameters<Theme["bg"]>[0]>> = {
    more: "toolSuccessBg",
    less: "toolErrorBg",
};

const segmenter = new Intl.Segmenter();

// Numera las líneas de un diff de git, que empieza en el primer trozo. Sin escapar.
export function readLines(diff: readonly string[]): DiffLine[] {
    let before = 0;
    let now = 0;
    return diff.map((line): DiffLine => {
        const chunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/s.exec(line);
        if (chunk) {
            before = Number(chunk[1]);
            now = Number(chunk[2]);
            // El nombre de la función, si git lo encontró.
            return { kind: "chunk", text: clear(chunk[3]!.trim()) };
        }
        const text = clear(line.slice(1));
        switch (line[0]) {
            case "+":
                return { kind: "more", num: now++, text };
            case "-":
                return { kind: "less", num: before++, text };
            case "\\":
                return { kind: "notice", text };
            default:
                before++;
                return { kind: "equal", num: now++, text };
        }
    });
}

// El retorno de carro del final es de los archivos de Windows. Otro partiría la línea
// en dos al juntarlas.
function clear(text: string) {
    return text.replace(/\r$/, "").replace(/\r/g, "␍");
}

// Reparte un texto sin color en filas de `ancho` columnas, sin perder nada.
export function split(text: string, width: number): string[] {
    if (visibleWidth(text) <= width) {
        return [text];
    }
    const rows: string[] = [];
    let row = "";
    let busy = 0;
    for (const { segment } of segmenter.segment(text)) {
        const measures = visibleWidth(segment);
        if (busy + measures > width && row !== "") {
            rows.push(row);
            row = "";
            busy = 0;
        }
        row += segment;
        busy += measures;
    }
    return [...rows, row];
}
