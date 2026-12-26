import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

// Los ajustes de qode van en su propio archivo: settings.json es de Pi.
export function rutaDeAjustes() {
    return join(getAgentDir(), "qode.json");
}

function leer(ruta: string): Record<string, unknown> {
    let texto: string;
    try {
        texto = readFileSync(ruta, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return {};
        }
        throw error;
    }
    const datos: unknown = JSON.parse(texto);
    if (typeof datos !== "object" || datos === null || Array.isArray(datos)) {
        throw new Error(`${ruta}: invalid JSON object`);
    }
    return datos as Record<string, unknown>;
}

// Un ajuste, o undefined si no está o el archivo no es válido.
export function leerAjuste(ruta: string, clave: string): unknown {
    try {
        return leer(ruta)[clave];
    } catch {
        return undefined;
    }
}

// Conserva las demás claves. Falla antes que sobrescribir un archivo dañado,
// que el usuario puede querer arreglar.
export function guardarAjuste(ruta: string, clave: string, valor: unknown) {
    const datos = { ...leer(ruta), [clave]: valor };
    mkdirSync(dirname(ruta), { recursive: true });
    writeFileSync(ruta, `${JSON.stringify(datos, null, 2)}\n`);
}
