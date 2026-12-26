import { realpathSync } from "node:fs";
import { basename, dirname } from "node:path";
import type { Api, Model } from "@earendil-works/pi-ai";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { git } from "./git.ts";
import type { Run } from "./git.ts";
import type { Level } from "./model.ts";
import { readSetting, saveSetting } from "./settings.ts";

// Which model each role uses and how much it thinks. The `profiles` extension edits it and
// `subagents` follows it.

export const ROLES = ["main", "explorer", "writer", "verifier", "review"] as const;
export type Role = (typeof ROLES)[number];

export interface Choice {
    // "provider/id". Without it, the main agent's.
    model?: string;
    thinking?: Level;
    // The one to use when `model` cannot be used or fails.
    fallback?: string;
}

export type Profile = Partial<Record<Role, Choice>>;

// The session's own profile is kept in its conversation, so /resume brings it back.
export const PROFILE_ENTRY = "qode-profile";

// In qode.json.
const SETTING = "profiles";

export const LEVELS: readonly Level[] = ["off", "minimal", "low", "medium", "high", "xhigh", "max"];

/** The role of a kind of subagent: the reviewers share one. */
export function roleOf(agent: string): Role | undefined {
    if (agent.startsWith("review-")) {
        return "review";
    }
    return ROLES.find((role) => role === agent && role !== "main");
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

// The file is the user's to edit: what is not understood is left out.
export function parseProfile(value: unknown): Profile {
    const profile: Profile = {};
    if (!isObject(value)) {
        return profile;
    }
    for (const role of ROLES) {
        const data = value[role];
        if (!isObject(data)) {
            continue;
        }
        const thinking = LEVELS.find((level) => level === data["thinking"]);
        const choice: Choice = {
            ...(typeof data["model"] === "string" && { model: data["model"] }),
            ...(thinking && { thinking }),
            ...(typeof data["fallback"] === "string" && { fallback: data["fallback"] }),
        };
        if (Object.keys(choice).length > 0) {
            profile[role] = choice;
        }
    }
    return profile;
}

export interface Saved {
    default?: Profile;
    // By the folder of the project.
    projects: Record<string, Profile>;
}

export function readProfiles(path: string): Saved {
    const value = readSetting(path, SETTING);
    const data = isObject(value) ? value : {};
    const projects = isObject(data["projects"]) ? data["projects"] : {};
    return {
        ...(isObject(data["default"]) && { default: parseProfile(data["default"]) }),
        projects: Object.fromEntries(
            Object.entries(projects).map(([project, profile]) => [project, parseProfile(profile)]),
        ),
    };
}

export function saveProfiles(path: string, saved: Saved) {
    saveSetting(path, SETTING, saved);
}

export type Source = "session" | "project" | "default" | "none";

export interface Effective {
    profile: Profile;
    source: Source;
}

/** The profile in force: the session's, or else the project's, or else the default one. */
export function effectiveProfile(
    entries: readonly { type: string; customType?: string; data?: unknown }[],
    saved: Saved,
    project: string,
): Effective {
    const own = entries.findLast((entry) => entry.type === "custom" && entry.customType === PROFILE_ENTRY);
    if (own) {
        return { profile: parseProfile(own.data), source: "session" };
    }
    if (Object.hasOwn(saved.projects, project)) {
        return { profile: saved.projects[project]!, source: "project" };
    }
    return saved.default
        ? { profile: saved.default, source: "default" }
        : { profile: {}, source: "none" };
}

/** What identifies the project of a folder: the same from each of its worktrees. */
export async function projectOf(execute: Run, folder: string) {
    const common = (await git(execute, folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]))?.trim();
    const root = common ? (basename(common) === ".git" ? dirname(common) : common) : folder;
    try {
        return realpathSync(root);
    } catch {
        return root;
    }
}

export const modelKey = ({ provider, id }: Pick<Model<Api>, "provider" | "id">) => `${provider}/${id}`;

/** The model named "provider/id", only if it can be used. */
export function findModel(
    registry: Pick<ExtensionContext["modelRegistry"], "find" | "hasConfiguredAuth">,
    key: string,
) {
    const slash = key.indexOf("/");
    const model = slash < 0 ? undefined : registry.find(key.slice(0, slash), key.slice(slash + 1));
    return model && registry.hasConfiguredAuth(model) ? model : undefined;
}

// Pi internals: what pi-ai's getSupportedThinkingLevels() does, which pi does not give to
// extensions. Check it when updating pi.
export function levelsOf(model: Pick<Model<Api>, "reasoning" | "thinkingLevelMap">): Level[] {
    if (!model.reasoning) {
        return ["off"];
    }
    return LEVELS.filter((level) => {
        const mapped = model.thinkingLevelMap?.[level];
        return mapped !== null && (mapped !== undefined || (level !== "xhigh" && level !== "max"));
    });
}

/** The level, or the nearest one the model supports: upwards first, as pi does. */
export function clampLevel(model: Parameters<typeof levelsOf>[0], level: Level): Level {
    const supported = levelsOf(model);
    const at = LEVELS.indexOf(level);
    return (
        LEVELS.slice(at).find((other) => supported.includes(other)) ??
        LEVELS.slice(0, at).findLast((other) => supported.includes(other)) ??
        "off"
    );
}
