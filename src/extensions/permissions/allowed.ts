// Lo que ya está permitido sin preguntar: en el archivo, en la sesión o con
// --allow.

import { runsCommands } from "../../shared/shell.ts";
import type { RuleList } from "./saved.ts";
import { meets, forbids } from "./rules.ts";

export type Call = { toolName: string; input: unknown };

const commandOf = ({ toolName, input }: Call) =>
    runsCommands(toolName) ? String((input as { command?: unknown }).command ?? "") : undefined;

export function allows(list: RuleList, call: Call) {
    const command = commandOf(call);
    return command === undefined ? list.tools.includes(call.toolName) : meets(command, list.bash);
}

export function denies(list: RuleList, call: Call) {
    const command = commandOf(call);
    // Prohibir la herramienta bash prohíbe ejecutar comandos, con esa o con otra.
    return (
        list.tools.includes(call.toolName) ||
        (command !== undefined && (list.tools.includes("bash") || forbids(command, list.bash)))
    );
}

// «--allow "edit,npm test"»: edit es editar dentro del proyecto, los nombres
// que empiezan por mcp__ son herramientas y lo demás, comandos.
export function readFlag(value: unknown): { edit: boolean; list: RuleList } {
    const parts = typeof value === "string" ? value.split(",").map((p) => p.trim()) : [];
    const others = parts.filter((p) => p !== "" && p !== "edit");
    return {
        edit: parts.includes("edit"),
        list: {
            bash: others.filter((p) => !p.startsWith("mcp__")),
            tools: others.filter((p) => p.startsWith("mcp__")),
        },
    };
}
