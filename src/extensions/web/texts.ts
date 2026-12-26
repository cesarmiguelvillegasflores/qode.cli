import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        searching: "Search the web",
        reading: "Read the page",
        results: (count: number) => (count === 1 ? "1 result" : `${count} results`),
        read: (characters: number) => `${characters} characters`,
        more: "there is more",
        redirected: (to: string) => `redirects to another site: ${to}`,
    },
    es: {
        searching: "Buscar en la web",
        reading: "Leer la página",
        results: (count) => (count === 1 ? "1 resultado" : `${count} resultados`),
        read: (characters) => `${characters} caracteres`,
        more: "hay más",
        redirected: (to) => `redirige a otro sitio: ${to}`,
    },
});
