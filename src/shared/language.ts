// El idioma de los textos de qode. Es uno para todo el proceso: lo fija la
// extensión `idioma` y las demás solo lo leen, al dibujar o al preguntar.

export const LANGUAGES = ["en", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

// Se emite por `pi.events` cuando el usuario cambia de idioma, para lo que Pi
// guarda y no vuelve a leer, como las descripciones de los comandos.
export const LANGUAGE_EVENT = "qode:language";

let current: Language = "en";

export function currentLanguage() {
    return current;
}

export function setLanguage(language: Language) {
    current = language;
}

export function isLanguage(value: unknown): value is Language {
    return LANGUAGES.some((language) => language === value);
}

// Los textos de una extensión. El inglés decide qué claves hay: si a otro
// idioma le falta una, o le sobra, falla el typecheck.
export function createTexts<T>(
    byLanguage: { en: T } & Record<Exclude<Language, "en">, NoInfer<T>>,
): () => T {
    return () => byLanguage[current];
}
