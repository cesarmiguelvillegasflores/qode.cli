import { homedir } from "node:os";
import { sep } from "node:path";

// The folder with "~" instead of the home folder.
export function abbreviateFolder(folder: string) {
    const home = homedir();
    return folder === home || folder.startsWith(home + sep)
        ? `~${folder.slice(home.length)}`
        : folder;
}
