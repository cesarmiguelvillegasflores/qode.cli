import type { Idioma } from "../../shared/language.ts";

// El idioma de los mensajes del sistema, por orden de prioridad en POSIX. Sin
// esas variables (Windows), el que detecta Node.
export function idiomaDelSistema(
    entorno: Readonly<Record<string, string | undefined>>,
    detectado = Intl.DateTimeFormat().resolvedOptions().locale,
): Idioma {
    const valor = entorno["LC_ALL"] || entorno["LC_MESSAGES"] || entorno["LANG"] || detectado;
    return /^es(?![a-z])/i.test(valor) ? "es" : "en";
}
