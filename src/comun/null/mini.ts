import { PET_MINI, PET_MINI_BRAILLE } from "../pet.ts";

// Las terminales que dibujan ellas mismas los octantes, sin depender de la
// fuente. No hay forma de preguntarlo: se reconocen por su entorno, que también
// heredan los multiplexores.
function dibujaOctantes(entorno: NodeJS.ProcessEnv) {
    return (
        entorno["KITTY_WINDOW_ID"] !== undefined ||
        entorno["KITTY_PID"] !== undefined ||
        entorno["GHOSTTY_RESOURCES_DIR"] !== undefined ||
        /^(xterm-kitty|xterm-ghostty|foot)/.test(entorno["TERM"] ?? "")
    );
}

// null en miniatura, junto al chat.
export function dibujoMini(entorno: NodeJS.ProcessEnv): readonly string[] {
    return dibujaOctantes(entorno) ? PET_MINI : PET_MINI_BRAILLE;
}
