import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, isAbsolute } from "node:path";
import { git } from "./git.ts";
import type { Run } from "./git.ts";
import { exists, realPath } from "./paths.ts";

// Creating a project's repository: `main`, a first commit and `dev`, where one works.

// The first commit goes through all the files of the project.
const LONG = 120_000;

// What never goes into a first commit that the user did not look at.
const SECRETS = [
    ".env",
    ".env.*",
    "!.env.example",
    "!.env.sample",
    "!.env.template",
    "*.pem",
    "*.key",
    "*.p12",
    "*.pfx",
    "*.keystore",
    "*.jks",
    "id_rsa*",
    "id_ed25519*",
    ".netrc",
    ".npmrc",
    "credentials.json",
    "service-account*.json",
];
const DEPENDENCIES = ["node_modules/", ".venv/", "venv/", "__pycache__/", "*.pyc", ".next/", "target/", ".DS_Store"];

function holdsRepositories(folder: string) {
    try {
        return readdirSync(folder, { withFileTypes: true }).some(
            (entry) => entry.isDirectory() && exists(join(folder, entry.name, ".git")),
        );
    } catch {
        return false;
    }
}

/**
 * Whether it makes sense to offer a new repository in that folder. Not if there is already one
 * that git could not read, nor in the home folder or above it, which would gather everything
 * the user has, nor in a folder of projects.
 */
export function canBeCreated(folder: string, personal = homedir()) {
    const real = realPath(folder);
    const inside = relative(real, realPath(personal));
    if (inside === "" || (!inside.startsWith("..") && !isAbsolute(inside)) || holdsRepositories(real)) {
        return false;
    }
    for (let current = real; ; current = dirname(current)) {
        if (exists(join(current, ".git"))) {
            return false;
        }
        if (current === dirname(current)) {
            return true;
        }
    }
}

export type Identity = "name" | "email";

// Asks for what git lacks to commit and keeps it in this repository only, never in the global
// configuration: each project can have its own. false if the user does not give it.
export async function ensureIdentity(run: Run, folder: string, ask: (what: Identity) => Promise<string | undefined>) {
    for (const what of ["name", "email"] as const) {
        if ((await git(run, folder, ["config", "--get", `user.${what}`]))?.trim()) {
            continue;
        }
        const value = (await ask(what))?.trim();
        if (!value) {
            return false;
        }
        if ((await git(run, folder, ["config", "--local", `user.${what}`, value])) === undefined) {
            throw new Error(`git config --local user.${what} failed.`);
        }
    }
    return true;
}

// Returns the `.gitignore` it had to write, if there was none.
function keepOutSecrets(folder: string) {
    const lines = `${[...SECRETS, ...DEPENDENCIES].join("\n")}\n`;
    const ignore = join(folder, ".gitignore");
    if (!existsSync(ignore)) {
        writeFileSync(ignore, lines, { flag: "wx" });
        return ignore;
    }
    // The user's file is not touched: what it may lack is ignored in this copy only.
    mkdirSync(join(folder, ".git", "info"), { recursive: true });
    appendFileSync(join(folder, ".git", "info", "exclude"), `\n${lines}`);
    return undefined;
}

/**
 * A new repository with the folder's files in a first commit on `main`, left on `dev`. All or
 * nothing: false if the user does not give their identity, and it throws if git fails. Only for
 * a folder `canBeCreated()` accepts, since undoing it removes `.git`.
 */
export async function createRepository(run: Run, folder: string, ask: (what: Identity) => Promise<string | undefined>) {
    const must = async (...args: string[]) => {
        if ((await git(run, folder, args, LONG)) === undefined) {
            throw new Error(`git ${args[0]} failed.`);
        }
    };
    await must("init", "--quiet");
    let ignore: string | undefined;
    const undo = () => {
        rmSync(join(folder, ".git"), { recursive: true, force: true });
        if (ignore) {
            rmSync(ignore, { force: true });
        }
    };
    try {
        // Also with a git too old for `init -b`.
        await must("symbolic-ref", "HEAD", "refs/heads/main");
        if (!(await ensureIdentity(run, folder, ask))) {
            undo();
            return false;
        }
        ignore = keepOutSecrets(folder);
        await must("add", "--all");
        // A branch needs a commit, also in an empty folder.
        await must("commit", "--quiet", "--allow-empty", "-m", "Initial commit");
        await must("checkout", "--quiet", "-b", "dev");
        return true;
    } catch (error) {
        undo();
        throw error;
    }
}
