import { getJson, list, record, text } from "./fetch.ts";
import type { Fetcher } from "./fetch.ts";
import type { Offer, Variable } from "./offer.ts";

// The official MCP registry. Anyone can publish in it, so nothing there is reviewed, and what
// becomes a command or an address is only taken in the shape expected of it.

const REGISTRY = "https://registry.modelcontextprotocol.io/v0/servers";

const PACKAGE = /^[@a-z0-9][a-z0-9@._/:-]*$/i;
const VERSION = /^[a-z0-9][a-z0-9.+_-]*$/i;
const VARIABLE = /^[a-z_][a-z0-9_]*$/i;

function address(value: unknown) {
    const written = text(value);
    try {
        // With "{…}" in it, part of the address is left to be filled in.
        return /[{}\s]/.test(written) || new URL(written).protocol !== "https:" ? undefined : written;
    } catch {
        return undefined;
    }
}

function remote(server: Record<string, unknown>) {
    for (const each of list(server["remotes"])) {
        const url = each["type"] === "streamable-http" ? address(each["url"]) : undefined;
        if (!url) {
            continue;
        }
        const needed = list(each["headers"]).filter((header) => header["isRequired"] === true || header["isSecret"] === true);
        if (needed.length === 0) {
            return { access: "remote" as const, target: url };
        }
        // Only the header that carries a key can be asked for.
        if (needed.every((header) => text(header["name"]).toLowerCase() === "authorization")) {
            return { access: "key" as const, target: url };
        }
    }
    return undefined;
}

// The command that runs a published package, or undefined if it needs more than its name.
function command(each: Record<string, unknown>) {
    const id = text(each["identifier"]);
    const version = text(each["version"]);
    if (!PACKAGE.test(id) || (version && !VERSION.test(version)) || record(each["transport"])["type"] !== "stdio") {
        return undefined;
    }
    const asks = [...list(each["packageArguments"]), ...list(each["runtimeArguments"])];
    if (asks.some((argument) => argument["isRequired"] === true)) {
        return undefined;
    }
    switch (each["registryType"]) {
        case "npm":
            return `npx -y ${version ? `${id}@${version}` : id}`;
        case "pypi":
            return `uvx ${version ? `${id}@${version}` : id}`;
        case "oci":
            return `docker run -i --rm ${id}`;
        default:
            return undefined;
    }
}

function local(server: Record<string, unknown>) {
    for (const each of list(server["packages"])) {
        const target = command(each);
        if (!target) {
            continue;
        }
        const env: Variable[] = list(each["environmentVariables"])
            .filter((variable) => VARIABLE.test(text(variable["name"])))
            .map((variable) => ({
                name: text(variable["name"]),
                required: variable["isRequired"] === true,
                secret: variable["isSecret"] === true,
                description: text(variable["description"]) || undefined,
            }));
        // Docker only passes on what it is told to.
        const passed = each["registryType"] === "oci" ? env.map(({ name }) => `-e ${name} `).join("") : "";
        return { access: "local" as const, target: target.replace("--rm ", `--rm ${passed}`), env };
    }
    return undefined;
}

// "io.github.author/weather-mcp" → "weather".
function shortName(name: string) {
    const [space = "", last = ""] = name.split("/");
    const generic = /^(mcp|server|mcp-server)$/i;
    const chosen = generic.test(last) || !last ? space.split(".").at(-1)! : last;
    const cleaned = chosen
        .replace(/^(mcp-server-|server-|mcp-)|(-mcp-server|-mcp|-server)$/gi, "")
        .replace(/[^A-Za-z0-9_-]/g, "-")
        .replace(/^-+|-+$/g, "");
    return cleaned || "server";
}

export function toOffers(answer: unknown): Offer[] {
    return list(record(answer)["servers"]).flatMap((entry) => {
        const server = record(entry["server"]);
        const name = text(server["name"]);
        const way = remote(server) ?? local(server);
        if (!name || !way) {
            return [];
        }
        const repository = text(record(server["repository"])["url"]);
        const offer: Offer = {
            id: shortName(name),
            title: text(server["title"]) || name,
            description: text(server["description"]),
            ...way,
            page: address(server["websiteUrl"]) ?? address(repository),
            featured: false,
        };
        return [offer];
    });
}

// The registry looks for the words in the names of the servers.
export async function searchRegistry(query: string, signal: AbortSignal, fetcher?: Fetcher) {
    const url = `${REGISTRY}?${new URLSearchParams({ search: query, limit: "50", version: "latest" })}`;
    return toOffers(await getJson(url, signal, fetcher));
}
