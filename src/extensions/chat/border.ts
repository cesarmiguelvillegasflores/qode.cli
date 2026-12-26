import type { Theme } from "@earendil-works/pi-coding-agent";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { dimsBorder } from "../../shared/roles.ts";

// El color del borde, y con él el de los paneles y el logo, es siempre el del
// nivel que Pi trae de fábrica: el nivel actual solo colorea su nombre en la
// barra superior.
const LEVEL = "medium";

// Pi cambia el color del borde del editor con el nivel de razonamiento y el modo
// bash. Aquí se queda fijo, salvo en el modo bash, que sí conviene distinguir.
// Además, Pi lo dibuja con «─», el trazo más fino de una terminal: para que se
// vea más fino solo se puede atenuar. Devuelve cómo deshacerlo.
export function dressBorder(editor: EditorComponent, topic: () => Theme) {
    // El que ponga Pi, para devolvérselo.
    let base = editor.borderColor;
    if (!base) {
        return () => {};
    }
    const put = (property: PropertyDescriptor) =>
        Object.defineProperty(editor, "borderColor", {
            configurable: true,
            enumerable: true,
            ...property,
        });
    put({
        get: () => borderColorOf(topic(), inBashMode(editor)),
        set: (added: EditorComponent["borderColor"]) => (base = added),
    });
    return () => void put({ value: base, writable: true });
}

// Como lo decide Pi. Comparar colores no basta: en un tema, el del modo bash
// puede ser el de algún nivel.
function inBashMode(editor: EditorComponent) {
    return editor.getText().trimStart().startsWith("!");
}

function borderColorOf(theme: Theme, bash: boolean) {
    const color = bash ? theme.getBashModeBorderColor() : theme.getThinkingBorderColor(LEVEL);
    if (!dimsBorder(theme.name)) {
        return color;
    }
    // Si ya es suave, como el de estos niveles, atenuado casi desaparece.
    const soft = (["off", "minimal"] as const).some(
        (level) => theme.getThinkingBorderColor(level)("─") === color("─"),
    );
    return soft ? color : (text: string) => `\x1b[2m${color(text)}\x1b[22m`;
}
