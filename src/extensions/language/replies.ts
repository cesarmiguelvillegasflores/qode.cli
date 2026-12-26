import type { Language } from "../../shared/language.ts";

const NAMES: Record<Language, string> = { en: "English", es: "Spanish" };

// Lo que se le dice al modelo. Va en inglés, como el resto del prompt de Pi.
export function languageInstruction(language: Language) {
    return (
        `Reply to the user in ${NAMES[language]}, unless they ask for another language. ` +
        "This only applies to what you say to the user: code, comments, file contents and " +
        "commit messages follow the conventions of the project."
    );
}
