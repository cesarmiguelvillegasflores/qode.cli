import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

// Los ajustes de qode van en su propio archivo: settings.json es de Pi.
export function settingsPath() {
    return join(getAgentDir(), "qode.json");
}

function read(path: string): Record<string, unknown> {
    let text: string;
    try {
        text = readFileSync(path, "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            return {};
        }
        throw error;
    }
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
        throw new Error(`${path}: invalid JSON object`);
    }
    return data as Record<string, unknown>;
}

// Un ajuste, o undefined si no está o el archivo no es válido.
export function readSetting(path: string, settingKey: string): unknown {
    try {
        return read(path)[settingKey];
    } catch {
        return undefined;
    }
}

// Conserva las demás claves. Falla antes que sobrescribir un archivo dañado,
// que el usuario puede querer arreglar.
export function saveSetting(path: string, settingKey: string, value: unknown) {
    const data = { ...read(path), [settingKey]: value };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}
