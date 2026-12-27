import { readFile } from "node:fs/promises";
import { convertToPng, detectSupportedImageMimeTypeFromFile, resizeImage } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";

// The thumbnails of the images named in what is being written.

export interface Picture {
    // Small, to be sent to the terminal.
    png: Buffer;
    // Those of the image itself.
    width: number;
    height: number;
}

const THUMBNAIL = { maxWidth: 640, maxHeight: 480 };
const MOST_COLUMNS = 32;
// Between two thumbnails.
const GAP = 3;

/** undefined if it is gone or is not an image. */
export async function loadPicture(path: string): Promise<Picture | undefined> {
    try {
        const mimeType = await detectSupportedImageMimeTypeFromFile(path);
        const small = mimeType ? await resizeImage(await readFile(path), mimeType, THUMBNAIL) : null;
        // Kitty only takes PNG.
        const png =
            small && (small.mimeType === "image/png" ? small : await convertToPng(small.data, small.mimeType));
        return png
            ? { png: Buffer.from(png.data, "base64"), width: small.originalWidth, height: small.originalHeight }
            : undefined;
    } catch {
        return undefined;
    }
}

/** The cells a thumbnail takes, with the proportions of its image and no taller than it. */
export function cellsFor(
    image: { width: number; height: number },
    cell: { widthPx: number; heightPx: number },
    mostRows: number,
    mostColumns = MOST_COLUMNS,
) {
    const most = Math.max(1, Math.min(MOST_COLUMNS, mostColumns));
    let rows = Math.max(1, Math.min(mostRows, Math.ceil(image.height / cell.heightPx)));
    let columns = Math.round((rows * cell.heightPx * image.width) / image.height / cell.widthPx);
    if (columns > most) {
        columns = most;
        rows = Math.max(1, Math.min(mostRows, Math.round((columns * cell.widthPx * image.height) / image.width / cell.heightPx)));
    }
    return { columns: Math.max(1, columns), rows };
}

export interface Thumbnail {
    // Its image, if the terminal draws them; every line `columns` wide.
    lines: string[];
    columns: number;
    label: string;
}

/** The thumbnails side by side, each with its label below, on as many bands as they need. */
export function arrange(thumbnails: readonly Thumbnail[], width: number, paint: (label: string) => string) {
    const bands: Thumbnail[][] = [];
    const wide = ({ columns, label }: Thumbnail) => Math.max(columns, visibleWidth(label));
    let used = Infinity;
    for (const thumbnail of thumbnails) {
        if (used + GAP + wide(thumbnail) > width) {
            bands.push([]);
            used = -GAP;
        }
        used += GAP + wide(thumbnail);
        bands.at(-1)!.push(thumbnail);
    }
    return bands.flatMap((band) => {
        const rows = Math.max(...band.map(({ lines }) => lines.length));
        return Array.from({ length: rows + 1 }, (_, row) =>
            band
                .map((thumbnail) => {
                    // The label goes right below its image, however tall the others are.
                    const isLabel = row === thumbnail.lines.length;
                    const content = isLabel ? paint(thumbnail.label) : (thumbnail.lines[row] ?? "");
                    const length = isLabel
                        ? visibleWidth(thumbnail.label)
                        : thumbnail.lines[row] === undefined
                          ? 0
                          : thumbnail.columns;
                    return content + " ".repeat(wide(thumbnail) - length);
                })
                .join(" ".repeat(GAP))
                .trimEnd(),
        );
    });
}
