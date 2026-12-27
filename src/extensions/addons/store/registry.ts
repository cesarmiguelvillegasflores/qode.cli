import { getJson, list, record, text } from "./fetch.ts";
import type { Fetcher } from "./fetch.ts";
import type { Argument, Asked, Header, Offer } from "./offer.ts";

// The official MCP registry. Anyone can publish in it, so nothing there is reviewed, and what
// becomes a command or an address is only taken in the shape expected of it.

const REGISTRY = "https://registry.modelcontextprotocol.io/v0/servers";

const PACKAGE = /^[@a-z0-9][a-z0-9@._/:-]*$/i;
const VERSION = /^[a-z0-9][a-z0-9.+_-]*$/i;
const VARIABLE = /^[a-z_][a-z0-9_]*$/i;

function address(value: unknown) {
    const written = text(value);
    try {
        return /[{}\s]/.test(written) || new URL(written).protocol !== "https:" ? undefined : written;
    } catch {
        return undefined;
    }
}

const HEADER = /^[A-Za-z0-9-]+$/;
const PART = /\{([\w.-]+)\}/g;

const asked = (spec: Record<string, unknown>, name: string): Asked => ({
    name,
    required: spec["isRequired"] === true,
    secret: spec["isSecret"] === true,
    description: text(spec["description"]) || undefined,
});

// What must be written in an address with "{…}" in it, or undefined if it is not one of https.
function fillable(each: Record<string, unknown>) {
    const url = text(each["url"]);
    const names = [...new Set([...url.matchAll(PART)].map((part) => part[1]!))];
    if (!address(url.replace(PART, "x"))) {
        return undefined;
    }
    const specs = record(each["variables"]);
    return { url, fill: names.map((name) => ({ ...asked(record(specs[name]), name), required: true })) };
}

// The headers it needs or keeps secret, or undefined if one cannot be written.
function headersOf(each: Record<string, unknown>) {
    const needed = list(each["headers"]).filter((header) => header["isRequired"] === true || header["isSecret"] === true);
    if (needed.some((header) => !HEADER.test(text(header["name"])))) {
        return undefined;
    }
    return needed.map((header): Header => {
        const name = text(header["name"]);
        const template = text(header["value"]);
        const one = template.match(PART)?.length === 1;
        return {
            ...asked(header, name),
            secret: header["isSecret"] === true || name.toLowerCase() === "authorization",
            ...(one && { template }),
        };
    });
}

function remote(server: Record<string, unknown>) {
    for (const each of list(server["remotes"])) {
        const way = each["type"] === "streamable-http" ? fillable(each) : undefined;
        const headers = way && headersOf(each);
        if (way && headers) {
            return {
                access: headers.length > 0 ? ("key" as const) : ("remote" as const),
                target: way.url,
                ...(way.fill.length > 0 && { fill: way.fill }),
                ...(headers.length > 0 && { headers }),
            };
        }
    }
    return undefined;
}

// What a command must be given after its name, or undefined if it cannot be.
function argumentsOf(each: Record<string, unknown>) {
    // What goes to the program that runs it, before its name, is not asked for.
    if (list(each["runtimeArguments"]).some((argument) => argument["isRequired"] === true)) {
        return undefined;
    }
    const needed = list(each["packageArguments"]).filter((argument) => argument["isRequired"] === true);
    if (needed.length > 0 && each["registryType"] === "oci") {
        return undefined;
    }
    const args: Argument[] = [];
    for (const [i, argument] of needed.entries()) {
        const flag = argument["type"] === "named" ? text(argument["name"]) : undefined;
        if (flag !== undefined && !/^--?[A-Za-z0-9][\w-]*$/.test(flag)) {
            return undefined;
        }
        const name = flag ?? (text(argument["valueHint"]) || text(argument["name"]) || `argument ${i + 1}`);
        args.push({ ...asked(argument, name), ...(flag && { flag }) });
    }
    return args;
}

// The command that runs a published package, or undefined if it cannot be told.
function command(each: Record<string, unknown>) {
    const id = text(each["identifier"]);
    const version = text(each["version"]);
    if (!PACKAGE.test(id) || (version && !VERSION.test(version)) || record(each["transport"])["type"] !== "stdio") {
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
        const args = argumentsOf(each);
        if (!target || !args) {
            continue;
        }
        const env = list(each["environmentVariables"])
            .filter((variable) => VARIABLE.test(text(variable["name"])))
            .map((variable) => asked(variable, text(variable["name"])));
        // Docker only passes on what it is told to.
        const passed = each["registryType"] === "oci" ? env.map(({ name }) => `-e ${name} `).join("") : "";
        return {
            access: "local" as const,
            target: target.replace("--rm ", `--rm ${passed}`),
            env,
            ...(args.length > 0 && { args }),
        };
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
