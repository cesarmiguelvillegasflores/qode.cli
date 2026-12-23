import { homedir } from "node:os";
import { sep } from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

// Sin sesión iniciada, Pi usa un modelo de relleno en vez de dejarlo vacío.
export function modeloReal({ model }: ExtensionContext) {
    const esRelleno =
        model?.provider === "unknown" &&
        model.id === "unknown" &&
        model.api === "unknown";
    return esRelleno ? undefined : model;
}

export function abreviarCarpeta(carpeta: string) {
    const casa = homedir();
    return carpeta === casa || carpeta.startsWith(casa + sep)
        ? `~${carpeta.slice(casa.length)}`
        : carpeta;
}
