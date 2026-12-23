import { homedir } from "node:os";
import { sep } from "node:path";

// La carpeta con «~» en vez de la carpeta personal.
export function abreviarCarpeta(carpeta: string) {
    const casa = homedir();
    return carpeta === casa || carpeta.startsWith(casa + sep)
        ? `~${carpeta.slice(casa.length)}`
        : carpeta;
}
