import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { atenuaElBorde } from "../../comun/papeles.ts";

// El color del borde, y con él el de los paneles y el logo, es siempre el del
// nivel que Pi trae de fábrica: el nivel actual solo colorea su nombre en la
// barra superior.
const NIVEL = "medium";

// Pi cambia el color del borde del editor con el nivel de razonamiento y el modo
// bash. Aquí se queda fijo, salvo en el modo bash, que sí conviene distinguir.
// Además, Pi lo dibuja con «─», el trazo más fino de una terminal: para que se
// vea más fino solo se puede atenuar. Devuelve cómo deshacerlo.
export function vestirBorde(editor: EditorComponent, tema: () => Theme) {
    // El que ponga Pi, para devolvérselo.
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
        get: () => colorDelBorde(tema(), enModoBash(editor)),
        set: (nuevo: EditorComponent["borderColor"]) => (base = nuevo),
    });
    return () => void poner({ value: base, writable: true });
}

// Como lo decide Pi. Comparar colores no basta: en un tema, el del modo bash
// puede ser el de algún nivel.
function enModoBash(editor: EditorComponent) {
    return editor.getText().trimStart().startsWith("!");
}

function colorDelBorde(theme: Theme, bash: boolean) {
    const color = bash ? theme.getBashModeBorderColor() : theme.getThinkingBorderColor(NIVEL);
    if (!atenuaElBorde(theme.name)) {
        return color;
    }
    // Si ya es suave, como el de estos niveles, atenuado casi desaparece.
    const suave = (["off", "minimal"] as const).some(
        (nivel) => theme.getThinkingBorderColor(nivel)("─") === color("─"),
    );
    return suave ? color : (texto: string) => `\x1b[2m${color(texto)}\x1b[22m`;
}
