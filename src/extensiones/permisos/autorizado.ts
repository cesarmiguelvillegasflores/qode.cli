// Lo que ya está permitido sin preguntar: en el archivo, en la sesión o con
// --allow.

import type { Lista } from "./guardados.ts";
import { cumple, prohibe } from "./reglas.ts";

export type Llamada = { toolName: string; input: unknown };

const comandoDe = ({ toolName, input }: Llamada) =>
    toolName === "bash" ? String((input as { command?: unknown }).command ?? "") : undefined;

export function permite(lista: Lista, llamada: Llamada) {
    const comando = comandoDe(llamada);
    return comando === undefined ? lista.tools.includes(llamada.toolName) : cumple(comando, lista.bash);
}

export function deniega(lista: Lista, llamada: Llamada) {
    const comando = comandoDe(llamada);
    return (
        lista.tools.includes(llamada.toolName) || (comando !== undefined && prohibe(comando, lista.bash))
    );
}

// «--allow "edit,npm test"»: edit es editar dentro del proyecto, los nombres
// que empiezan por mcp__ son herramientas y lo demás, comandos.
export function leerBandera(valor: unknown): { editar: boolean; lista: Lista } {
    const partes = typeof valor === "string" ? valor.split(",").map((p) => p.trim()) : [];
    const otras = partes.filter((p) => p !== "" && p !== "edit");
    return {
        editar: partes.includes("edit"),
        lista: {
            bash: otras.filter((p) => !p.startsWith("mcp__")),
            tools: otras.filter((p) => p.startsWith("mcp__")),
        },
    };
}
