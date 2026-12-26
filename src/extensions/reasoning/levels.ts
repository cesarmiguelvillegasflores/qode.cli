import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Nivel = ReturnType<ExtensionAPI["getThinkingLevel"]>;

// De menos a más. Cada modelo admite solo algunos.
const NIVELES: readonly Nivel[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

export type Direccion = 1 | -1;

/**
 * Pasa al nivel siguiente (1) o anterior (-1) que admita el modelo y dice si
 * cambió: en los extremos no da la vuelta. Pi no dice a las extensiones qué
 * niveles admite, pero cambia uno que no vale por el más cercano hacia arriba
 * o, si no hay, hacia abajo: se prueba hasta que el nivel cambia. Mientras es
 * el mismo, Pi no avisa ni lo guarda.
 */
export function moverNivel(
    pi: Pick<ExtensionAPI, "getThinkingLevel" | "setThinkingLevel">,
    direccion: Direccion,
): boolean {
    const actual = pi.getThinkingLevel();
    for (let i = NIVELES.indexOf(actual) + direccion; i >= 0 && i < NIVELES.length; i += direccion) {
        pi.setThinkingLevel(NIVELES[i]!);
        if (pi.getThinkingLevel() !== actual) {
            return true;
        }
    }
    return false;
}
