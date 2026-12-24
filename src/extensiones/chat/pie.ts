import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { envolver } from "../../comun/envolver.ts";
import { ESTADO_MODO } from "../../comun/modo.ts";

// La línea de debajo del chat: el modo y los estados que ponen otras extensiones
// con `setStatus()`. Sin ellos queda vacía, pero sigue ahí: es donde se apoyan
// los pies de null.
export function lineaDelPie(estados: ReadonlyMap<string, string>, ancho: number) {
    const modo = estados.get(ESTADO_MODO);
    const otros = [...estados]
        .filter(([clave]) => clave !== ESTADO_MODO)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, texto]) => texto.replace(/\s+/g, " ").trim())
        .join(" ");
    // Siempre lo primero, para que no se mueva ni se recorte.
    return truncateToWidth([modo, otros].filter(Boolean).join("  "), ancho);
}

// Sustituye el pie de Pi, o el de otra extensión: la carpeta, la rama, el
// contexto, el costo y el modelo ya están en la barra superior. Devuelve cómo
// saber cuántas columnas ocupa el modo, que va al principio.
export function ponerPie(ctx: ExtensionContext): () => number {
    let leerEstados: () => ReadonlyMap<string, string> = () => new Map();
    ctx.ui.setFooter((_tui, _theme, datos) => {
        leerEstados = () => datos.getExtensionStatuses();
        return {
            render: (ancho) => [lineaDelPie(leerEstados(), ancho)],
            invalidate() {},
        };
    });
    return () => visibleWidth(leerEstados().get(ESTADO_MODO) ?? "");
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
