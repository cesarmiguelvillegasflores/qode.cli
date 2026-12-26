import { homedir } from "node:os";
import { sep } from "node:path";

// La carpeta con «~» en vez de la carpeta personal.
export function abbreviateFolder(folder: string) {
    const home = homedir();
    return folder === home || folder.startsWith(home + sep)
        ? `~${folder.slice(home.length)}`
        : folder;
}
