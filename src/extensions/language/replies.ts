import type { Idioma } from "../../shared/language.ts";

const NOMBRES: Record<Idioma, string> = { en: "English", es: "Spanish" };

// Lo que se le dice al modelo. Va en inglés, como el resto del prompt de Pi.
export function instruccionDeIdioma(idioma: Idioma) {
    return (
        `Reply to the user in ${NOMBRES[idioma]}, unless they ask for another language. ` +
        "This only applies to what you say to the user: code, comments, file contents and " +
        "commit messages follow the conventions of the project."
    );
}
