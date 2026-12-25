import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import type { Integracion } from "./integracion.ts";

// Pi tiene su lector de mcp.json, pero no lo exporta.

type Datos = Record<string, unknown>;

const esObjeto = (valor: unknown): valor is Datos =>
    typeof valor === "object" && valor !== null && !Array.isArray(valor);

// Pi trata igual «mi-servidor» y «mi_servidor».
const clave = (nombre: string) => nombre.replace(/[^A-Za-z0-9_]/g, "_");

async function leerArchivo(ruta: string): Promise<[nombre: string, entrada: Datos][]> {
    try {
        const datos: unknown = JSON.parse(await readFile(ruta, "utf8"));
        const servidores = esObjeto(datos) ? datos["mcpServers"] : undefined;
        return esObjeto(servidores)
            ? Object.entries(servidores).filter((par): par is [string, Datos] => esObjeto(par[1]))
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
export async function leerServidores(
    { carpetaPi, proyecto, confiado }: { carpetaPi: string; proyecto: string; confiado: boolean },
    registrados: ReturnType<ExtensionAPI["getMcpServers"]>,
): Promise<string[]> {
    const servidores = new Map<string, { nombre: string; activo: boolean }>();
    const poner = (nombre: string, activo: boolean) => servidores.set(clave(nombre), { nombre, activo });
    for (const { name, config } of registrados) {
        poner(name, config.enabled !== false);
    }
    for (const [nombre, entrada] of await leerArchivo(join(carpetaPi, "mcp.json"))) {
        poner(nombre, entrada["enabled"] !== false);
    }
    const delProyecto = confiado ? await leerArchivo(join(proyecto, CONFIG_DIR_NAME, "mcp.json")) : [];
    for (const [nombre, entrada] of delProyecto) {
        const anterior = servidores.get(clave(nombre));
        // Sin decir cómo se conecta, solo cambia ajustes de uno que ya existe.
        const completo = ["command", "url", "type"].some((campo) => campo in entrada);
        if (completo || anterior) {
            const heredado = completo || anterior === undefined ? true : anterior.activo;
            poner(nombre, "enabled" in entrada ? entrada["enabled"] !== false : heredado);
        }
    }
    return [...servidores.values()].filter(({ activo }) => activo).map(({ nombre }) => nombre);
}

/**
 * Pi no dice a las extensiones si un servidor está conectado, así que se deduce:
 * lo está si registró herramientas, y se está conectando si su espacio de
 * nombres sigue pendiente.
 */
export function estadoDe(
    servidor: string,
    pi: Pick<ExtensionAPI, "getAllTools" | "getPendingNamespaces">,
): Integracion["estado"] {
    const esSuyo = (espacio: { name: string; aliases?: readonly string[] } | undefined) =>
        espacio?.aliases?.includes(servidor) || espacio?.name === `mcp__${clave(servidor)}`;
    if (pi.getAllTools().some(({ namespace }) => esSuyo(namespace))) {
        return "lista";
    }
    return pi.getPendingNamespaces().some(({ namespace }) => esSuyo(namespace)) ? "conectando" : "caida";
}
