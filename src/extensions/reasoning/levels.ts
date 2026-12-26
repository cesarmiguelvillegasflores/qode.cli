import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Level = ReturnType<ExtensionAPI["getThinkingLevel"]>;

// De menos a más. Cada modelo admite solo algunos.
const LEVELS: readonly Level[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export type Direction = 1 | -1;

/**
 * Pasa al nivel siguiente (1) o anterior (-1) que admita el modelo y dice si
 * cambió: en los extremos no da la vuelta. Pi no dice a las extensiones qué
 * niveles admite, pero cambia uno que no vale por el más cercano hacia arriba
 * o, si no hay, hacia abajo: se prueba hasta que el nivel cambia. Mientras es
 * el mismo, Pi no avisa ni lo guarda.
 */
export function moveLevel(
    pi: Pick<ExtensionAPI, "getThinkingLevel" | "setThinkingLevel">,
    direction: Direction,
): boolean {
    const current = pi.getThinkingLevel();
    for (let i = LEVELS.indexOf(current) + direction; i >= 0 && i < LEVELS.length; i += direction) {
        pi.setThinkingLevel(LEVELS[i]!);
        if (pi.getThinkingLevel() !== current) {
            return true;
        }
    }
    return false;
}
