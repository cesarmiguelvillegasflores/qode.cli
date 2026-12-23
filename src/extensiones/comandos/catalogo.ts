import { fuzzyFilter } from "@earendil-works/pi-tui";
import type { AutocompleteProvider } from "@earendil-works/pi-tui";
import { escaparLinea } from "../../comun/texto.ts";

export interface Comando {
    // Sin la barra inicial, tal como se ejecuta.
    nombre: string;
    descripcion: string;
}

// Pi describe este comando con el atajo que ahora abre el menú.
const DESCRIPCIONES: Record<string, string> = {
    "scoped-models": "Enable/disable models for cycling",
};

// `pi.getCommands()` no incluye los comandos propios de Pi (/model, /new…), así
// que se pide al autocompletado del editor lo mismo que muestra al escribir «/».
export async function leerComandos(proveedor: AutocompleteProvider): Promise<Comando[]> {
    const sugerencias = await proveedor.getSuggestions(["/"], 0, 1, {
        signal: new AbortController().signal,
    });
    return (sugerencias?.items ?? []).map(({ value, description }) => ({
        nombre: value,
        descripcion: escaparLinea(
            (DESCRIPCIONES[value] ?? description ?? "").replace(/\s+/g, " ").trim(),
        ),
    }));
}

// Las skills se encuentran con o sin su prefijo.
export function filtrarComandos(comandos: Comando[], busqueda: string) {
    const texto = busqueda.trim().replace(/^\//, "");
    return texto === ""
        ? comandos
        : fuzzyFilter(comandos, texto, ({ nombre }) =>
              nombre.startsWith("skill:") ? `${nombre.slice("skill:".length)} ${nombre}` : nombre,
          );
}
