import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// La metodología son archivos Markdown en la raíz del paquete, para leerla y
// cambiarla sin tocar código (docs/adr/0002-metodologia-en-markdown.md).
const RAIZ = new URL("../../../", import.meta.url);

// Las reglas que van siempre en el prompt.
export function leerReglas() {
    return readFileSync(new URL("rules/workflow.md", RAIZ), "utf8").trim();
}

// Lo que el modelo lee solo cuando lo necesita.
export const CARPETA_SKILLS = fileURLToPath(new URL("skills", RAIZ));
