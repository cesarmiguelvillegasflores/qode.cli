import { DefaultPackageManager, SettingsManager } from "@earendil-works/pi-coding-agent";
import { nameOf, sourceName } from "../../shared/plugins.ts";
import type { Integration } from "./integration.ts";

/**
 * Pi's packages and the extensions the user added, without qode's or pi's. Those with all their
 * extensions turned off do not come out.
 */
export async function readPlugins({
    piFolder,
    project,
    trusted,
}: {
    piFolder: string;
    project: string;
    trusted: boolean;
}): Promise<Integration[]> {
    const manager = new DefaultPackageManager({
        cwd: project,
        agentDir: piFolder,
        settingsManager: SettingsManager.create(project, piFolder, { projectTrusted: trusted }),
    });
    // It only looks: what is missing is not installed.
    const remainingMissing = new Set<string>();
    const { extensions, skills, prompts, themes } = await manager.resolve(async (source) => {
        remainingMissing.add(source);
        return "skip";
    });
    const plugins = new Map<string, Integration>();
    // A package may bring only skills or themes.
    const resources = [
        ...extensions,
        ...[...skills, ...prompts, ...themes].filter(({ metadata }) => metadata.origin === "package"),
    ];
    for (const resource of resources) {
        if (resource.enabled && resource.metadata.source !== "builtin") {
            const name = nameOf(resource);
            plugins.set(name, { name, status: "list" });
        }
    }
    for (const source of remainingMissing) {
        const name = sourceName(source);
        plugins.set(name, { name, status: "down" });
    }
    return [...plugins.values()].sort((a, b) => a.name.localeCompare(b.name));
}
