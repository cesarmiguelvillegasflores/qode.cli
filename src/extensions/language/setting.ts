import { saveSetting, readSetting } from "../../shared/settings.ts";
import { isLanguage } from "../../shared/language.ts";
import type { Language } from "../../shared/language.ts";

const KEY = "language";

// El idioma elegido, o undefined si no se eligió o el archivo no es válido.
export function readLanguage(path: string): Language | undefined {
    const value = readSetting(path, KEY);
    return isLanguage(value) ? value : undefined;
}

export function saveLanguage(path: string, language: Language) {
    saveSetting(path, KEY, language);
}
