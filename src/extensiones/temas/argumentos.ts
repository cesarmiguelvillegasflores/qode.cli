import { CARPETA_PALETAS } from "./catalogo.ts";

// Subcomandos de Pi: se reconocen por el primer argumento antes de leer las
// opciones, y algunos rechazan las que no conocen.
const SUBCOMANDOS = new Set([
    "install",
    "remove",
    "uninstall",
    "update",
    "list",
    "config",
    "auth",
    "mcp",
]);

// Pi aplica el tema guardado al arrancar, antes de que las extensiones
// aporten temas con `resources_discover`; con `--theme` ya están cargados.
export function argumentosConTemas(argumentos: readonly string[]): string[] {
    const fin = argumentos.indexOf("--");
    const opciones = fin === -1 ? argumentos : argumentos.slice(0, fin);
    if (SUBCOMANDOS.has(sinCarpetaDeAgente(opciones)[0] ?? "")) {
        return [...argumentos];
    }
    const temas = ["--theme", CARPETA_PALETAS];
    return fin === -1
        ? [...argumentos, ...temas]
        : [...opciones, ...temas, ...argumentos.slice(fin)];
}

// Como `applyAgentDirArg()` de Pi, que quita `--agent-dir <carpeta>` antes de
// buscar el subcomando.
function sinCarpetaDeAgente(opciones: readonly string[]): string[] {
    const resto: string[] = [];
    for (let i = 0; i < opciones.length; i++) {
        if (opciones[i] === "--agent-dir") {
            i++;
        } else {
            resto.push(opciones[i]!);
        }
    }
    return resto;
}
