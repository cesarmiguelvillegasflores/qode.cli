// Lo que se lee de un archivo de tema de Pi, que la TUI no expone.

export interface TemaJson {
    vars?: Record<string, string | number>;
    export?: { pageBg?: string | number };
}

const HEX = /^#[0-9a-f]{6}$/i;

// El fondo del tema es `export.pageBg`, directo o como nombre de una variable.
export function fondoDeTema(tema: TemaJson): string | undefined {
    let valor = tema.export?.pageBg;
    const vistos = new Set<string>();
    while (typeof valor === "string" && !HEX.test(valor)) {
        if (vistos.has(valor)) {
            return undefined;
        }
        vistos.add(valor);
        valor = tema.vars?.[valor];
    }
    return typeof valor === "string" ? valor.toLowerCase() : undefined;
}
