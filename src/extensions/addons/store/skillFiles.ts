import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { parseFrontmatter } from "@earendil-works/pi-coding-agent";
import { complaint, run } from "../run.ts";

// Downloading one skill of a git repository and installing it. Only its folder is taken and
// nothing of it is run: it is looked at first and copied after.

const MAX_FILES = 200;
const MAX_BYTES = 10 * 1024 * 1024;
// How many SKILL.md are opened looking for a name.
const MAX_LOOKED = 40;

export interface SkillFile {
    // From the skill's folder, with "/".
    path: string;
    size: number;
}

export interface DownloadedSkill {
    // The name of the folder it is installed in.
    name: string;
    description: string;
    license: string | undefined;
    // Where its files are for now.
    folder: string;
    files: SkillFile[];
    // Deletes what was downloaded.
    discard: () => void;
}

export type SkillProblem = "notFound" | "links" | "tooLarge" | "exists";

export class SkillError extends Error {
    readonly problem: SkillProblem;
    constructor(problem: SkillProblem) {
        super(problem);
        this.problem = problem;
    }
}

async function git(args: string[], signal: AbortSignal, cwd?: string) {
    const result = await run("git", ["-c", "core.symlinks=false", "-c", "core.autocrlf=false", ...args], {
        cwd,
        signal,
        timeout: 180_000,
        // It must never stop to ask for a password, nor fetch large files.
        env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_LFS_SKIP_SMUDGE: "1" },
    });
    if (result.code !== 0) {
        throw new Error(complaint(result));
    }
    return result.stdout;
}

interface Entry {
    mode: string;
    oid: string;
    path: string;
}

function meta(content: string) {
    try {
        return parseFrontmatter<{ name?: unknown; description?: unknown; license?: unknown }>(content).frontmatter;
    } catch {
        return {};
    }
}

// The folder of the skill: the one with its name, or the one whose SKILL.md says it.
async function findFolder(entries: Entry[], skill: string, repo: string, signal: AbortSignal) {
    const manifests = entries
        .filter(({ path }) => posix.basename(path) === "SKILL.md")
        .sort((a, b) => a.path.length - b.path.length);
    const folderOf = (entry: Entry) => (entry.path === "SKILL.md" ? "" : posix.dirname(entry.path));
    const byName = manifests.find((entry) => posix.basename(folderOf(entry)) === skill);
    if (byName) {
        return folderOf(byName);
    }
    for (const entry of manifests.slice(0, MAX_LOOKED)) {
        if (meta(await git(["cat-file", "blob", entry.oid], signal, repo)).name === skill) {
            return folderOf(entry);
        }
    }
    if (manifests.length === 1) {
        return folderOf(manifests[0]!);
    }
    throw new SkillError("notFound");
}

function installName(written: unknown, skill: string) {
    const valid = /^[a-z0-9][a-z0-9-]{0,63}$/;
    if (typeof written === "string" && valid.test(written)) {
        return written;
    }
    const cleaned = skill.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    return cleaned || "skill";
}

export async function downloadSkill(url: string, skill: string, signal: AbortSignal): Promise<DownloadedSkill> {
    const temporary = mkdtempSync(join(tmpdir(), "qode-skill-"));
    const discard = () => rmSync(temporary, { recursive: true, force: true });
    try {
        const repo = join(temporary, "repository");
        await git(["clone", "--depth", "1", "--filter=blob:none", "--no-checkout", "--quiet", "--", url, repo], signal);
        const entries = (await git(["ls-tree", "-r", "-z", "--full-tree", "HEAD"], signal, repo))
            .split("\0")
            .filter(Boolean)
            .map((line) => {
                const [mode = "", , oid = ""] = line.slice(0, line.indexOf("\t")).split(" ");
                return { mode, oid, path: line.slice(line.indexOf("\t") + 1) };
            });
        const folder = await findFolder(entries, skill, repo, signal);
        const own = folder ? entries.filter(({ path }) => path.startsWith(`${folder}/`)) : entries;
        // A link could point anywhere in the computer, and a submodule is another repository.
        if (own.some(({ mode }) => mode !== "100644" && mode !== "100755")) {
            throw new SkillError("links");
        }
        if (own.length > MAX_FILES) {
            throw new SkillError("tooLarge");
        }
        await git(["checkout", "--quiet", "HEAD", "--", folder ? `:(literal)${folder}` : "."], signal, repo);
        const root = join(repo, folder);
        const files = own.map(({ path }) => {
            const relative = folder ? path.slice(folder.length + 1) : path;
            const stat = lstatSync(join(root, relative));
            if (!stat.isFile()) {
                throw new SkillError("links");
            }
            return { path: relative, size: stat.size };
        });
        if (files.reduce((total, { size }) => total + size, 0) > MAX_BYTES) {
            throw new SkillError("tooLarge");
        }
        const header = meta(readFileSync(join(root, "SKILL.md"), "utf8"));
        const license = files.find(({ path }) => /^(licen[cs]e|copying)(\.\w+)?$/i.test(path));
        const firstLines = (path: string) =>
            readFileSync(join(root, path), "utf8").split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 2).join(" ");
        return {
            name: installName(header.name, skill),
            description: typeof header.description === "string" ? header.description : "",
            license: typeof header.license === "string" ? header.license : license && firstLines(license.path),
            folder: root,
            files: files.sort((a, b) => Number(b.path === "SKILL.md") - Number(a.path === "SKILL.md") || a.path.localeCompare(b.path)),
            discard,
        };
    } catch (error) {
        discard();
        throw error;
    }
}

// Into "<skills>/<name>", which must not be there yet.
export function installSkill(downloaded: DownloadedSkill, skillsFolder: string) {
    const destination = join(skillsFolder, downloaded.name);
    if (existsSync(destination)) {
        throw new SkillError("exists");
    }
    try {
        for (const { path } of downloaded.files) {
            const target = join(destination, path);
            mkdirSync(dirname(target), { recursive: true });
            copyFileSync(join(downloaded.folder, path), target);
        }
    } catch (error) {
        rmSync(destination, { recursive: true, force: true });
        throw error;
    }
    return destination;
}
