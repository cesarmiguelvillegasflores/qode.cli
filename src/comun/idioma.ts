// El idioma de los textos de qode. Es uno para todo el proceso: lo fija la
// extensión `idioma` y las demás solo lo leen, al dibujar o al preguntar.

export const IDIOMAS = ["en", "es"] as const;
export type Idioma = (typeof IDIOMAS)[number];

// Se emite por `pi.events` cuando el usuario cambia de idioma, para lo que Pi
// guarda y no vuelve a leer, como las descripciones de los comandos.
export const EVENTO_IDIOMA = "qode:idioma";

let actual: Idioma = "en";

export function idiomaActual() {
    return actual;
}

export function ponerIdioma(idioma: Idioma) {
    actual = idioma;
}

export function esIdioma(valor: unknown): valor is Idioma {
    return IDIOMAS.some((idioma) => idioma === valor);
}

// Los textos de una extensión. El inglés decide qué claves hay: si a otro
// idioma le falta una, o le sobra, falla el typecheck.
export function crearTextos<T>(
    porIdioma: { en: T } & Record<Exclude<Idioma, "en">, NoInfer<T>>,
): () => T {
    return () => porIdioma[actual];
}
