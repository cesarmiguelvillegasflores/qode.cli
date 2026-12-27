import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { packageManager } from "./inventory.ts";
import type { Extension, Server, Session, Skill } from "./inventory.ts";

// The changes the screen makes, all asked for by the user in it.

type Where = Pick<Session, "cwd" | "agentDir" | "projectTrusted">;

export type Kind = "skills" | "extensions";

// Only a file of its own, of the user or of the project, can be turned off or removed here: what
// comes in a package goes with the package, and what comes with qode.cli stays.
export const isOwn = (resource: Skill | Extension) =>
    resource.source === undefined && (resource.scope === "user" || resource.scope === "project");

// As `pi config` writes it: "-path" turns it off and "+path" on, in the settings of its scope.
export async function setEnabled(where: Where, kind: Kind, resource: Skill | Extension, enabled: boolean) {
    const { settingsManager } = packageManager(where);
    const isProject = resource.scope === "project";
    const settings = isProject ? settingsManager.getProjectSettings() : settingsManager.getGlobalSettings();
    const base = resource.baseDir ?? (isProject ? join(where.cwd, CONFIG_DIR_NAME) : where.agentDir);
    const pattern = relative(base, resource.path);
    const others = (settings[kind] ?? []).filter((entry) => entry.replace(/^[!+-]/, "") !== pattern);
    const updated = [...others, `${enabled ? "+" : "-"}${pattern}`];
    if (kind === "skills") {
        if (isProject) {
            settingsManager.setProjectSkillPaths(updated);
        } else {
            settingsManager.setSkillPaths(updated);
        }
    } else if (isProject) {
        settingsManager.setProjectExtensionPaths(updated);
    } else {
        settingsManager.setExtensionPaths(updated);
    }
    await settingsManager.flush();
}

// What removing it takes away: a skill's folder, or the single file.
export function removedPath(resource: Skill | Extension) {
    const file = basename(resource.path);
    return file === "SKILL.md" || /^index\.[cm]?[jt]s$/.test(file) ? dirname(resource.path) : resource.path;
}

// Nothing is deleted: it is moved to a folder of qode's, from where it can be brought back.
export function remove(resource: Skill | Extension, agentDir: string, now: Date) {
    const from = removedPath(resource);
    // Never anything that is not inside a folder of skills or extensions.
    const parents = dirname(from).split(sep);
    if (!isOwn(resource) || !parents.some((part) => part === "skills" || part === "extensions")) {
        throw new Error(`${from} is not removed by qode.cli`);
    }
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const to = join(agentDir, "qode-removed", `${stamp}-${basename(from)}`);
    mkdirSync(dirname(to), { recursive: true });
    // Copy first: a project may be on another disk, and what is not copied is not removed.
    cpSync(from, to, { recursive: true, verbatimSymlinks: true });
    rmSync(from, { recursive: true });
    return to;
}

// Turns an MCP server on or off in the mcp.json that defines it, leaving the rest as it is.
export function setServerEnabled(server: Server, enabled: boolean) {
    if (!server.file) {
        throw new Error(`${server.name} is not in a file`);
    }
    const text = readFileSync(server.file, "utf8");
    const config = JSON.parse(text);
    const entry = config.mcpServers?.[server.name];
    if (!entry) {
        throw new Error(`${server.file} does not define ${server.name}`);
    }
    // An entry that only overrides the user's one must say it: without it, theirs counts.
    if (enabled && (entry.command !== undefined || entry.url !== undefined)) {
        delete entry.enabled;
    } else {
        entry.enabled = enabled;
    }
    const indent = /^([ \t]+)\S/m.exec(text)?.[1] ?? "  ";
    writeFileSync(server.file, `${JSON.stringify(config, null, indent)}\n`);
}

// A command line as typed, in its words: quotes keep together what has spaces.
export function words(line: string) {
    return [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((match) => match[1] ?? match[2] ?? match[3]!);
}

export const isServerName = (name: string) => /^[A-Za-z0-9_-]+$/.test(name);

export interface Values {
    // Of a remote server, each as [name, value].
    headers?: [string, string][] | undefined;
    // Of a local one.
    env?: [string, string][] | undefined;
    // Words its command takes after what starts it.
    args?: string[] | undefined;
}

// The arguments of `pi mcp add`: an address, or the command that starts a local server.
export function addArguments(name: string, target: string, project: boolean, { headers, env, args }: Values = {}) {
    const options = ["mcp", "add", name, ...(project ? ["-l"] : [])];
    const each = (flag: string, values: [string, string][] = []) =>
        values.flatMap(([key, value]) => [flag, `${key}=${value}`]);
    if (/^https?:\/\//.test(target.trim())) {
        return [...options, ...each("--header", headers), "--url", target.trim()];
    }
    return [...options, ...each("--env", env), "--", ...words(target), ...(args ?? [])];
}

export const removeArguments = (name: string, project: boolean) => ["mcp", "remove", name, ...(project ? ["-l"] : [])];

// Adds headers or variables to a server that is already there, leaving the rest as it is.
export function addServerValues(file: string, name: string, { headers = [], env = [] }: Values) {
    const config = JSON.parse(readFileSync(file, "utf8"));
    const entry = config.mcpServers?.[name];
    if (!entry) {
        throw new Error(`${file} does not define ${name}`);
    }
    if (headers.length > 0) {
        // Header names do not tell capitals apart: the new one takes the place of the old.
        const given = new Set(headers.map(([key]) => key.toLowerCase()));
        const kept = Object.entries(entry.headers ?? {}).filter(([key]) => !given.has(key.toLowerCase()));
        entry.headers = Object.fromEntries([...kept, ...headers]);
    }
    if (env.length > 0) {
        entry.env = { ...entry.env, ...Object.fromEntries(env) };
    }
    writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}
