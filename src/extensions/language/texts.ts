import { createTexts } from "../../shared/language.ts";
import type { Language } from "../../shared/language.ts";

// Each language is named in itself, so that whoever does not understand the one set can find
// it.
export const NAMES: Record<Language, string> = { en: "English", es: "Español" };

export const texts = createTexts({
    en: {
        description: "Choose the language",
        title: "Language",
        unknown: (value: string, options: string) =>
            `Unknown language: ${value}. Use ${options}.`,
        wasChanged: "Language changed to English",
        unsaved: (error: string) => `The language could not be saved: ${error}`,
    },
    es: {
        description: "Elegir el idioma",
        title: "Idioma",
        unknown: (value, options) => `Idioma desconocido: ${value}. Usa ${options}.`,
        wasChanged: "Idioma cambiado a español",
        unsaved: (error) => `No se pudo guardar el idioma: ${error}`,
    },
});
