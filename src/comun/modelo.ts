import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

// Sin sesión iniciada, Pi usa un modelo de relleno en vez de dejarlo vacío.
export function modeloReal({ model }: ExtensionContext) {
    const esRelleno =
        model?.provider === "unknown" &&
        model.id === "unknown" &&
        model.api === "unknown";
    return esRelleno ? undefined : model;
}
