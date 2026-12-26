import type { Language } from "../../shared/language.ts";

// El idioma de los mensajes del sistema, por orden de prioridad en POSIX. Sin
// esas variables (Windows), el que detecta Node.
export function systemLanguage(
    environment: Readonly<Record<string, string | undefined>>,
    detected = Intl.DateTimeFormat().resolvedOptions().locale,
): Language {
    const value = environment["LC_ALL"] || environment["LC_MESSAGES"] || environment["LANG"] || detected;
    return /^es(?![a-z])/i.test(value) ? "es" : "en";
}
