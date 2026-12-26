import { basename, dirname, extname, relative, sep } from "node:path";
import { DefaultPackageManager, SettingsManager } from "@earendil-works/pi-coding-agent";
import type { ResolvedResource } from "@earendil-works/pi-coding-agent";
import type { Integration } from "./integration.ts";

/**
 * Los paquetes de Pi y las extensiones que puso el usuario, sin las de qode ni
 * las de Pi. Los que tengan apagadas todas sus extensiones no salen.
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
    // Solo mira: lo que falte no se instala.
    const remainingMissing = new Set<string>();
    const { extensions, skills, prompts, themes } = await manager.resolve(async (source) => {
        remainingMissing.add(source);
        return "skip";
    });
    const plugins = new Map<string, Integration>();
    // Un paquete puede traer solo skills o temas.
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

export function nameOf({ path, metadata }: Pick<ResolvedResource, "path" | "metadata">) {
    if (metadata.origin === "package") {
        return sourceName(metadata.source);
    }
    // extensions/omarchy/extensions/footer.ts es de «omarchy»; footer.ts, de «footer».
    const parts = metadata.baseDir ? relative(metadata.baseDir, path).split(sep) : [];
    if (parts[0] === "extensions" && parts[1]) {
        return noExtension(parts[1]);
    }
    const name = noExtension(path);
    return name === "index" ? basename(dirname(path)) : name;
}

const noExtension = (path: string) => basename(path, extname(path));

/** «npm:@a/b@1.0» es «@a/b» y «git:github.com/a/b.git@v1», «b». */
export function sourceName(source: string) {
    if (source.startsWith("npm:")) {
        return source.slice(4).replace(/(?<=.)@[^/@]*$/, "");
    }
    const path = source.replace(/[/\\]+$/, "").split(/[/\\]/).at(-1)!;
    const isRemote = /^(git:|https?:|ssh:)/.test(source);
    return isRemote ? path.replace(/@.*$/, "").replace(/\.git$/, "") : path;
}
