import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, truncateToWidth } from "@earendil-works/pi-tui";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { envolver } from "../../comun/envolver.ts";

// La línea de debajo del chat: solo los estados que ponen otras extensiones con
// `setStatus()`. Sin ellos queda vacía, pero sigue ahí: es donde se apoyan los
// pies de null.
export function lineaDelPie(estados: ReadonlyMap<string, string>, ancho: number) {
    const textos = [...estados]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, texto]) => texto.replace(/\s+/g, " ").trim());
    return truncateToWidth(textos.join(" "), ancho);
}

// Sustituye el pie de Pi, o el de otra extensión: la carpeta, la rama, el
// contexto, el costo y el modelo ya están en la barra superior.
export function ponerPie(ctx: ExtensionContext) {
    ctx.ui.setFooter((_tui, _theme, datos) => ({
        render: (ancho) => [lineaDelPie(datos.getExtensionStatuses(), ancho)],
        invalidate() {},
    }));
}

type ConBorde = EditorComponent & {
    renderTopBorder(ancho: number, ocultas: number): string;
};

// Una extensión puede escribir la carpeta en el borde de arriba del chat, como
// la que trae Omarchy: también la dice la barra superior, así que ese borde se
// dibuja como el de Pi. Lo demás que ponga ahí se respeta. Devuelve cómo
// deshacerlo.
export function quitarCarpetaDelBorde(editor: EditorComponent, cwd: string): () => void {
    if (!("renderTopBorder" in editor)) {
        return () => {};
    }
    const dePi = (CustomEditor.prototype as unknown as ConBorde).renderTopBorder;
    const carpeta = abreviarCarpeta(cwd);
    return envolver(editor as ConBorde, "renderTopBorder", (dibujar) => (ancho, ocultas) => {
        const linea = dibujar(ancho, ocultas);
        return stripTerminalSequences(linea).includes(` ${carpeta} `)
            ? dePi.call(editor as ConBorde, ancho, ocultas)
            : linea;
    });
}
