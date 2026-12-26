// Parte un comando en sus órdenes. Lo usan la lista de solo lectura y las reglas.

// Un «>» que solo descarta la salida o junta los errores con ella.
const DISCARD = /^(?:[12]?>\s?\/dev\/null|2>&1)(?=$|[\s;|&])/;
// Fuera de comillas pueden escribir, ejecutar otra cosa o nombrar archivos que
// no se ven en el comando.
const SPECIAL = /[$`\\(){}<>#*?[\]!\n\r]/;

// Las órdenes unidas con |, &&, || o ;, cada una con sus argumentos. Devuelve
// undefined ante cualquier otra sintaxis de la shell.
export function separate(command: string): string[][] | undefined {
    const segmentList: string[][] = [[]];
    let word: string | undefined;
    const terminate = () => {
        if (word !== undefined) {
            segmentList.at(-1)!.push(word);
            word = undefined;
        }
    };
    for (let i = 0; i < command.length; ) {
        const rest = command.slice(i);
        const letter = command[i]!;
        const discarding = word === undefined ? DISCARD.exec(rest) : null;
        const joining = /^(\|\||&&|\||;)/.exec(rest);
        if (discarding) {
            i += discarding[0].length;
        } else if (joining) {
            terminate();
            segmentList.push([]);
            i += joining[0].length;
        } else if (letter === " " || letter === "\t") {
            terminate();
            i++;
        } else if (letter === "'" || letter === '"') {
            const end = command.indexOf(letter, i + 1);
            const inside = command.slice(i + 1, end);
            // Entre comillas dobles, la shell aún interpreta estos.
            if (end === -1 || (letter === '"' && /[$`\\!]/.test(inside))) {
                return undefined;
            }
            word = (word ?? "") + inside;
            i = end + 1;
        } else if (letter === "&" || SPECIAL.test(letter)) {
            return undefined;
        } else {
            word = (word ?? "") + letter;
            i++;
        }
    }
    terminate();
    return segmentList.every((segment) => segment.length > 0) ? segmentList : undefined;
}
