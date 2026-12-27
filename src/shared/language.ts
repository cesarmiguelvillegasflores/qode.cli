// The language of qode's texts. It is one for the whole process: the `language` extension sets
// it and the others only read it, when drawing or asking.

export const LANGUAGES = ["en", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

// Emitted through `pi.events` when the user changes language, for what pi keeps and does not
// read again, like command descriptions.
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

// An extension's texts. English decides which keys there are: if another language is missing
// one, or has one too many, the typecheck fails.
export function createTexts<T>(
    byLanguage: { en: T } & Record<Exclude<Language, "en">, NoInfer<T>>,
): () => T {
    return () => byLanguage[current];
}
