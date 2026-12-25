// Parte un comando en sus órdenes. Lo usan la lista de solo lectura y las reglas.

// Un «>» que solo descarta la salida o junta los errores con ella.
const DESCARTE = /^(?:[12]?>\s?\/dev\/null|2>&1)(?=$|[\s;|&])/;
// Fuera de comillas pueden escribir, ejecutar otra cosa o nombrar archivos que
// no se ven en el comando.
const ESPECIALES = /[$`\\(){}<>#*?[\]!\n\r]/;

// Las órdenes unidas con |, &&, || o ;, cada una con sus argumentos. Devuelve
// undefined ante cualquier otra sintaxis de la shell.
export function separar(comando: string): string[][] | undefined {
    const ordenes: string[][] = [[]];
    let palabra: string | undefined;
    const terminar = () => {
        if (palabra !== undefined) {
            ordenes.at(-1)!.push(palabra);
            palabra = undefined;
        }
    };
    for (let i = 0; i < comando.length; ) {
        const resto = comando.slice(i);
        const letra = comando[i]!;
        const descarte = palabra === undefined ? DESCARTE.exec(resto) : null;
        const union = /^(\|\||&&|\||;)/.exec(resto);
        if (descarte) {
            i += descarte[0].length;
        } else if (union) {
            terminar();
            ordenes.push([]);
            i += union[0].length;
        } else if (letra === " " || letra === "\t") {
            terminar();
            i++;
        } else if (letra === "'" || letra === '"') {
            const fin = comando.indexOf(letra, i + 1);
            const dentro = comando.slice(i + 1, fin);
            // Entre comillas dobles, la shell aún interpreta estos.
            if (fin === -1 || (letra === '"' && /[$`\\!]/.test(dentro))) {
                return undefined;
            }
            palabra = (palabra ?? "") + dentro;
            i = fin + 1;
        } else if (letra === "&" || ESPECIALES.test(letra)) {
            return undefined;
        } else {
            palabra = (palabra ?? "") + letra;
            i++;
        }
    }
    terminar();
    return ordenes.every((orden) => orden.length > 0) ? ordenes : undefined;
}
