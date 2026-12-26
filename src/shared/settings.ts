import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

// qode's settings go in their own file: settings.json is pi's.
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

// A setting, or undefined if it is missing or the file is not valid.
export function readSetting(path: string, settingKey: string): unknown {
    try {
        return read(path)[settingKey];
    } catch {
        return undefined;
    }
}

// Keeps the other keys. Fails rather than overwrite a damaged file, which the user may want to
// fix.
export function saveSetting(path: string, settingKey: string, value: unknown) {
    const data = { ...read(path), [settingKey]: value };
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}
