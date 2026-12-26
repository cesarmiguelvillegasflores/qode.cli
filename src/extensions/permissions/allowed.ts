// What is already allowed without asking: in the file, in the session or with --allow.

import { runsCommands } from "../../shared/shell.ts";
import type { RuleList } from "./saved.ts";
import { meets, forbids } from "./rules.ts";
import { WEB_FETCH_TOOL } from "../../shared/web.ts";

export type Call = { toolName: string; input: unknown };

const commandOf = ({ toolName, input }: Call) =>
    runsCommands(toolName) ? String((input as { command?: unknown }).command ?? "") : undefined;

export function allows(list: RuleList, call: Call) {
    const command = commandOf(call);
    return command === undefined ? list.tools.includes(call.toolName) : meets(command, list.bash);
}

export function denies(list: RuleList, call: Call) {
    const command = commandOf(call);
    // Forbidding the bash tool forbids running commands, with that one or another.
    return (
        list.tools.includes(call.toolName) ||
        (command !== undefined && (list.tools.includes("bash") || forbids(command, list.bash)))
    );
}

// '--allow "edit,npm test"': edit is editing inside the project, names starting with mcp__ and
// qode's page reader are tools and the rest, commands.
const isTool = (name: string) => name.startsWith("mcp__") || name === WEB_FETCH_TOOL;

export function readFlag(value: unknown): { edit: boolean; list: RuleList } {
    const parts = typeof value === "string" ? value.split(",").map((p) => p.trim()) : [];
    const others = parts.filter((p) => p !== "" && p !== "edit");
    return {
        edit: parts.includes("edit"),
        list: {
            bash: others.filter((p) => !isTool(p)),
            tools: others.filter(isTool),
        },
    };
}
