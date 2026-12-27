import { existsSync, readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
    CONFIG_DIR_NAME,
    DefaultPackageManager,
    SettingsManager,
    parseFrontmatter,
} from "@earendil-works/pi-coding-agent";
import type { ResolvedResource, SlashCommandInfo } from "@earendil-works/pi-coding-agent";
import { nameOf } from "../../shared/plugins.ts";

// What the user can have added to qode.cli: skills, MCP servers, packages and extensions.

// The skills that come with qode.cli and are not part of the workflow.
export const BUNDLED_SKILLS = fileURLToPath(new URL("skills", import.meta.url));
export const SKILL_CREATOR = "skill-creator";
// What is inside qode.cli's own folder came with it.
const QODE_FOLDER = fileURLToPath(new URL("../../..", import.meta.url));

// "builtin" comes with qode.cli; "temporary", with -e, only for this run.
export type Scope = "user" | "project" | "temporary" | "builtin";

interface Resource {
    name: string;
    path: string;
    scope: Scope;
    enabled: boolean;
    // The package it comes from, or undefined if it is a file of its own.
    source?: string | undefined;
    // Where the settings' patterns for it start.
    baseDir?: string | undefined;
}

export interface Skill extends Resource {
    description: string;
}

// Several can be one plugin: those of a folder such as extensions/omarchy.
export type Extension = Resource & { plugin: string };

export interface Server {
    name: string;
    // "extension": registered by one, not in a file.
    scope: "user" | "project" | "extension";
    // The mcp.json that defines it.
    file?: string | undefined;
    // The command with its arguments, or the address.
    target: string;
    // Its address, if it is a remote one, and whether it sends a key of its own.
    url?: string | undefined;
    key?: boolean | undefined;
    enabled: boolean;
    // How many tools it gives now: none while it is off or not connected.
    tools: number;
    // Why it gives none: it is connecting, the session has not read it, or it did not connect.
    state: "ready" | "connecting" | "reload" | "down";
}

export interface Package {
    source: string;
    scope: "user" | "project";
    path?: string | undefined;
}

export interface Inventory {
    skills: Skill[];
    servers: Server[];
    packages: Package[];
    extensions: Extension[];
    // What could not be read.
    errors: string[];
}

export interface Session {
    cwd: string;
    agentDir: string;
    projectTrusted: boolean;
    commands: readonly SlashCommandInfo[];
    tools: readonly { name: string }[];
    registered: readonly { name: string; config: unknown }[];
    // Whether a server is still connecting, and whether the session has it at all.
    connecting?: (server: string) => boolean;
    loaded?: (server: string) => boolean;
}

export function packageManager({ cwd, agentDir, projectTrusted }: Pick<Session, "cwd" | "agentDir" | "projectTrusted">) {
    const settingsManager = SettingsManager.create(cwd, agentDir, { projectTrusted });
    // "capture": nothing of npm or git is written over the interface, and they never prompt.
    const manager = new DefaultPackageManager({ cwd, agentDir, settingsManager, commandOutput: "capture" });
    return { manager, settingsManager };
}

const real = (path: string) => {
    try {
        return realpathSync(path);
    } catch {
        return path;
    }
};

const inside = (path: string, folder: string) => {
    const from = relative(folder, path);
    return from !== "" && !from.startsWith(`..${sep}`) && from !== "..";
};

function skillAt(path: string): { name: string; description: string } | undefined {
    try {
        const { frontmatter } = parseFrontmatter<Record<string, unknown>>(readFileSync(path, "utf8"));
        const { name, description } = frontmatter;
        const folder = basename(path) === "SKILL.md" ? basename(dirname(path)) : basename(path, ".md");
        return {
            name: typeof name === "string" && name !== "" ? name : folder,
            description: typeof description === "string" ? description : "",
        };
    } catch {
        return undefined;
    }
}

const sourceOf = ({ metadata }: ResolvedResource) => (metadata.origin === "package" ? metadata.source : undefined);

// pi's own extensions, such as the MCP one, are not something the user added.
const isOfPi = ({ metadata, path }: ResolvedResource) => metadata.source === "builtin" || path.startsWith("builtin:");

function extensionName(path: string) {
    const file = basename(path);
    return /^index\.[cm]?[jt]s$/.test(file) ? basename(dirname(path)) : file.replace(/\.[cm]?[jt]s$/, "");
}

// An mcp.json as pi reads it (docs/mcp.md): an entry of the project without command nor address
// only changes the user's one with that name.
export function readServers(cwd: string, agentDir: string, projectTrusted: boolean) {
    const servers = new Map<string, Omit<Server, "tools" | "state">>();
    const errors: string[] = [];
    const files: ["user" | "project", string][] = [["user", join(agentDir, "mcp.json")]];
    if (projectTrusted) {
        files.push(["project", join(cwd, CONFIG_DIR_NAME, "mcp.json")]);
    }
    for (const [scope, file] of files) {
        if (!existsSync(file)) {
            continue;
        }
        try {
            const entries = Object.entries(JSON.parse(readFileSync(file, "utf8")).mcpServers ?? {});
            for (const [name, value] of entries) {
                const entry = (value ?? {}) as {
                    command?: string;
                    args?: string[];
                    url?: string;
                    headers?: Record<string, unknown>;
                    enabled?: boolean;
                };
                const known = servers.get(name);
                const target = entry.url ?? (entry.command ? [entry.command, ...(entry.args ?? [])].join(" ") : undefined);
                if (target === undefined) {
                    if (known) {
                        servers.set(name, { ...known, scope, file, enabled: entry.enabled ?? known.enabled });
                    }
                    continue;
                }
                const key = Object.keys(entry.headers ?? {}).some((header) => header.toLowerCase() === "authorization");
                servers.set(name, {
                    name,
                    scope,
                    file,
                    target,
                    ...(entry.url !== undefined && { url: entry.url, key }),
                    enabled: entry.enabled !== false,
                });
            }
        } catch (error) {
            errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    return { servers: [...servers.values()], errors };
}

// What each server is written as in mcp.json, by name. A project's entry that does not say how
// it connects only changes the user's one.
export function serverConfigs(cwd: string, agentDir: string, projectTrusted: boolean) {
    const configs = new Map<string, Record<string, unknown>>();
    const files = [join(agentDir, "mcp.json"), ...(projectTrusted ? [join(cwd, CONFIG_DIR_NAME, "mcp.json")] : [])];
    for (const file of files) {
        try {
            const entries = Object.entries(JSON.parse(readFileSync(file, "utf8")).mcpServers ?? {});
            for (const [name, value] of entries) {
                const entry = value as Record<string, unknown>;
                const isWhole = "url" in entry || "command" in entry;
                configs.set(name, isWhole ? entry : { ...configs.get(name), ...entry });
            }
        } catch {
            // It does not exist or is not valid: readServers says which.
        }
    }
    return configs;
}

// The prefix pi gives the tools of a server.
export const toolPrefix = (server: string) => `mcp__${server.replace(/[^A-Za-z0-9_]/g, "_")}__`;

export async function readInventory(session: Session): Promise<Inventory> {
    const { cwd, agentDir, projectTrusted, commands, tools, registered } = session;
    const { manager } = packageManager(session);
    // Listing never installs what is missing.
    const resolved = await manager.resolve(async () => "skip");

    const skills = new Map<string, Skill>();
    for (const resource of resolved.skills) {
        const found = skillAt(resource.path);
        if (found) {
            const { scope, baseDir } = resource.metadata;
            const source = sourceOf(resource);
            skills.set(real(resource.path), {
                ...found,
                path: resource.path,
                scope,
                enabled: resource.enabled,
                source,
                baseDir,
            });
        }
    }
    // Those pi has loaded from somewhere else: qode's own and those of -e.
    for (const command of commands) {
        const { path } = command.sourceInfo;
        if (command.source !== "skill" || skills.has(real(path))) {
            continue;
        }
        const found = skillAt(path);
        if (found) {
            const scope = inside(path, QODE_FOLDER) ? "builtin" : command.sourceInfo.scope;
            skills.set(real(path), { ...found, path, scope, enabled: true });
        }
    }

    const { servers, errors } = readServers(cwd, agentDir, projectTrusted);
    for (const { name, config } of registered) {
        if (!servers.some((server) => server.name === name)) {
            const entry = config as { command?: string; url?: string; enabled?: boolean };
            servers.push({
                name,
                scope: "extension",
                target: entry.url ?? entry.command ?? "",
                enabled: entry.enabled !== false,
            });
        }
    }

    return {
        skills: [...skills.values()].sort((a, b) => a.name.localeCompare(b.name)),
        servers: servers
            .map((server): Server => {
                const count = tools.filter(({ name }) => name.startsWith(toolPrefix(server.name))).length;
                const isLoaded = server.scope === "extension" || (session.loaded?.(server.name) ?? true);
                const state = count > 0 ? "ready" : session.connecting?.(server.name) ? "connecting" : isLoaded ? "down" : "reload";
                return { ...server, tools: count, state };
            })
            .sort((a, b) => a.name.localeCompare(b.name)),
        packages: manager.listConfiguredPackages().map(({ source, scope, installedPath }) => ({
            source,
            scope,
            path: installedPath,
        })),
        extensions: resolved.extensions
            .filter((resource) => !isOfPi(resource))
            .map((resource) => ({
                name: extensionName(resource.path),
                plugin: nameOf(resource),
                path: resource.path,
                scope: resource.metadata.scope,
                enabled: resource.enabled,
                source: sourceOf(resource),
                baseDir: resource.metadata.baseDir,
            })),
        errors,
    };
}

// Whether the user already has a skill creator of their own, which pi would clash with ours.
export async function hasOwnCreator(session: Pick<Session, "cwd" | "agentDir" | "projectTrusted">) {
    const resolved = await packageManager(session).manager.resolve(async () => "skip");
    return resolved.skills.some(({ path, enabled }) => enabled && skillAt(path)?.name === SKILL_CREATOR);
}
