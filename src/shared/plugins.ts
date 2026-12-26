import { basename, dirname, extname, relative, sep } from "node:path";
import type { ResolvedResource } from "@earendil-works/pi-coding-agent";

// What a plugin is called: in STATS and in the screen of plugins it must be the same.

export function nameOf({ path, metadata }: Pick<ResolvedResource, "path" | "metadata">) {
    if (metadata.origin === "package") {
        return sourceName(metadata.source);
    }
    // extensions/omarchy/extensions/footer.ts belongs to "omarchy"; footer.ts, to "footer".
    const parts = metadata.baseDir ? relative(metadata.baseDir, path).split(sep) : [];
    if (parts[0] === "extensions" && parts[1]) {
        return noExtension(parts[1]);
    }
    const name = noExtension(path);
    return name === "index" ? basename(dirname(path)) : name;
}

const noExtension = (path: string) => basename(path, extname(path));

/** "npm:@a/b@1.0" is "@a/b" and "git:github.com/a/b.git@v1", "b". */
export function sourceName(source: string) {
    if (source.startsWith("npm:")) {
        return source.slice(4).replace(/(?<=.)@[^/@]*$/, "");
    }
    const path = source.replace(/[/\\]+$/, "").split(/[/\\]/).at(-1)!;
    const isRemote = /^(git:|https?:|ssh:)/.test(source);
    return isRemote ? path.replace(/@.*$/, "").replace(/\.git$/, "") : path;
}
