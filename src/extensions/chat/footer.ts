import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { abbreviateFolder } from "../../shared/folder.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { MODE_STATUS } from "../../shared/mode.ts";

// La línea de debajo del chat: el modo y los estados que ponen otras extensiones
// con `setStatus()`. Sin ellos queda vacía, pero sigue ahí: es donde se apoyan
// los pies de null.
export function footerLine(statuses: ReadonlyMap<string, string>, width: number) {
    const mode = statuses.get(MODE_STATUS);
    const others = [...statuses]
        .filter(([settingKey]) => settingKey !== MODE_STATUS)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, text]) => text.replace(/\s+/g, " ").trim())
        .join(" ");
    // Siempre lo primero, para que no se mueva ni se recorte.
    return truncateToWidth([mode, others].filter(Boolean).join("  "), width);
}

// Sustituye el pie de Pi, o el de otra extensión: la carpeta, la rama, el
// contexto, el costo y el modelo ya están en la barra superior. Devuelve cómo
// saber cuántas columnas ocupa el modo, que va al principio.
export function setFooterBar(ctx: ExtensionContext): () => number {
    let readStatuses: () => ReadonlyMap<string, string> = () => new Map();
    ctx.ui.setFooter((_tui, _theme, data) => {
        readStatuses = () => data.getExtensionStatuses();
        return {
            render: (width) => [footerLine(readStatuses(), width)],
            invalidate() {},
        };
    });
    return () => visibleWidth(readStatuses().get(MODE_STATUS) ?? "");
}

type WithBorder = EditorComponent & {
    renderTopBorder(width: number, hiddenOnes: number): string;
};

// Una extensión puede escribir la carpeta en el borde de arriba del chat, como
// la que trae Omarchy: también la dice la barra superior, así que ese borde se
// dibuja como el de Pi. Lo demás que ponga ahí se respeta. Devuelve cómo
// deshacerlo.
export function removeFolderFromBorder(editor: EditorComponent, cwd: string): () => void {
    if (!("renderTopBorder" in editor)) {
        return () => {};
    }
    const fromPi = (CustomEditor.prototype as unknown as WithBorder).renderTopBorder;
    const folder = abbreviateFolder(cwd);
    return wrapMethod(editor as WithBorder, "renderTopBorder", (draw) => (width, hiddenOnes) => {
        const line = draw(width, hiddenOnes);
        return stripTerminalSequences(line).includes(` ${folder} `)
            ? fromPi.call(editor as WithBorder, width, hiddenOnes)
            : line;
    });
}
