import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import type { Integration } from "./integration.ts";

// Pi tiene su lector de mcp.json, pero no lo exporta.

type Data = Record<string, unknown>;

const isObject = (value: unknown): value is Data =>
    typeof value === "object" && value !== null && !Array.isArray(value);

// Pi trata igual «mi-servidor» y «mi_servidor».
const settingKey = (name: string) => name.replace(/[^A-Za-z0-9_]/g, "_");

async function readFileData(path: string): Promise<[name: string, entry: Data][]> {
    try {
        const data: unknown = JSON.parse(await readFile(path, "utf8"));
        const servers = isObject(data) ? data["mcpServers"] : undefined;
        return isObject(servers)
            ? Object.entries(servers).filter((pair): pair is [string, Data] => isObject(pair[1]))
            : [];
    } catch {
        // No existe o no es válido: de eso ya avisa Pi.
        return [];
    }
}

/**
 * Los nombres de los servidores MCP activados, de mcp.json (el del proyecto,
 * solo si es de confianza) y de otras extensiones. De mcp.json no se guarda nada
 * más: puede tener claves.
 */
export async function readServers(
    { piFolder, project, trusted }: { piFolder: string; project: string; trusted: boolean },
    registered: ReturnType<ExtensionAPI["getMcpServers"]>,
): Promise<string[]> {
    const servers = new Map<string, { name: string; isActive: boolean }>();
    const put = (name: string, isActive: boolean) => servers.set(settingKey(name), { name, isActive });
    for (const { name, config } of registered) {
        put(name, config.enabled !== false);
    }
    for (const [name, entry] of await readFileData(join(piFolder, "mcp.json"))) {
        put(name, entry["enabled"] !== false);
    }
    const ofProject = trusted ? await readFileData(join(project, CONFIG_DIR_NAME, "mcp.json")) : [];
    for (const [name, entry] of ofProject) {
        const previous = servers.get(settingKey(name));
        // Sin decir cómo se conecta, solo cambia ajustes de uno que ya existe.
        const full = ["command", "url", "type"].some((field) => field in entry);
        if (full || previous) {
            const inherited = full || previous === undefined ? true : previous.isActive;
            put(name, "enabled" in entry ? entry["enabled"] !== false : inherited);
        }
    }
    return [...servers.values()].filter(({ isActive }) => isActive).map(({ name }) => name);
}

/**
 * Pi no dice a las extensiones si un servidor está conectado, así que se deduce:
 * lo está si registró herramientas, y se está conectando si su espacio de
 * nombres sigue pendiente.
 */
export function statusOf(
    server: string,
    pi: Pick<ExtensionAPI, "getAllTools" | "getPendingNamespaces">,
): Integration["status"] {
    const isTheirs = (space: { name: string; aliases?: readonly string[] } | undefined) =>
        space?.aliases?.includes(server) || space?.name === `mcp__${settingKey(server)}`;
    if (pi.getAllTools().some(({ namespace }) => isTheirs(namespace))) {
        return "list";
    }
    return pi.getPendingNamespaces().some(({ namespace }) => isTheirs(namespace)) ? "connecting" : "down";
}
