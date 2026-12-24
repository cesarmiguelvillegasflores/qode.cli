import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { atenuaElBorde } from "../../comun/papeles.ts";

// Pi dibuja los bordes del editor con «─», el trazo más fino de una terminal:
// para que se vean más finos solo se puede atenuar su color. Pi lo cambia
// según el nivel de pensamiento, así que se atenúa al leerlo. Devuelve cómo
// deshacerlo.
export function afinarBorde(editor: EditorComponent, tema: () => Theme) {
    let base = editor.borderColor;
    if (!base) {
        return () => {};
    }
    const poner = (propiedad: PropertyDescriptor) =>
        Object.defineProperty(editor, "borderColor", {
            configurable: true,
            enumerable: true,
            ...propiedad,
        });
    poner({
        get: () => base && atenuar(base, tema()),
        set: (nuevo: EditorComponent["borderColor"]) => (base = nuevo),
    });
    return () => void poner({ value: base, writable: true });
}

function atenuar(base: (texto: string) => string, theme: Theme) {
    if (!atenuaElBorde(theme.name)) {
        return base;
    }
    // Los de estos niveles ya son suaves: atenuados, casi desaparecen.
    const suave = (["off", "minimal"] as const).some(
        (nivel) => theme.getThinkingBorderColor(nivel)("─") === base("─"),
    );
    return suave ? base : (texto: string) => `\x1b[2m${base(texto)}\x1b[22m`;
}
