import type { ExtensionAPI, ExtensionContext, ThemeColor } from "@earendil-works/pi-coding-agent";

// Sin sesión iniciada, Pi usa un modelo de relleno en vez de dejarlo vacío.
export function modeloReal({ model }: ExtensionContext) {
    const esRelleno =
        model?.provider === "unknown" &&
        model.id === "unknown" &&
        model.api === "unknown";
    return esRelleno ? undefined : model;
}

export type Nivel = ReturnType<ExtensionAPI["getThinkingLevel"]>;

// Con el que se escribe el nombre del nivel, el único sitio donde se ve. Los dos
// primeros no usan el suyo, pensado para un borde: como texto apenas se leería.
export const COLOR_NIVEL = {
    off: "dim",
    minimal: "muted",
    low: "thinkingLow",
    medium: "thinkingMedium",
    high: "thinkingHigh",
    xhigh: "thinkingXhigh",
    max: "thinkingMax",
} as const satisfies Record<Nivel, ThemeColor>;
