import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { papelesDe } from "../papeles.ts";
import { buscarContenedor, esEditor } from "../tui.ts";

// El color de null, en cualquier parte: el que diga el tema o el del borde del
// chat. Pi cambia el del borde con el nivel de razonamiento y el modo bash, así
// que se lee cada vez que se pinta.
export function pintarNull(tui: TUI, tema: Theme, texto: string): string {
    const { mascota } = papelesDe(tema.name);
    if (mascota !== "borde") {
        return tema.fg(mascota, texto);
    }
    // Con un menú abierto, el editor sigue en el contenedor (paneles).
    const editor = buscarContenedor(tui)?.children.find(esEditor);
    return editor?.borderColor?.(texto) ?? tema.fg("border", texto);
}
