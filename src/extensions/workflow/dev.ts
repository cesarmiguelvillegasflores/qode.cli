import { git } from "../../shared/git.ts";
import type { Run } from "../../shared/git.ts";
import { CAUTIOUS } from "../../shared/worktrees.ts";
import type { Repository } from "./worktree.ts";
import { texts } from "./texts.ts";

// Work happens on a development branch and `main` keeps what works: it is suggested when a large
// task starts on `main` or `master`, until the user says to stay there.

const DEV = "dev";
const SWITCHING = 120_000;

export interface DevChoices {
    // Whether the user already chose to stay, in that project.
    declined: (project: string) => boolean;
    decline: (project: string) => void;
    // The folder is on another branch now.
    changed: (folder: string) => void;
}

// "failed" is that git could not move there, and nothing changed; "cancelled", no answer.
export async function suggestDev(
    run: Run,
    repository: Repository,
    ask: (question: string, choices: string[]) => Promise<string | undefined>,
    choices: DevChoices,
): Promise<"kept" | "moved" | "failed" | "cancelled"> {
    const { branch, root } = repository;
    if (!repository.hasCommits || (branch !== "main" && branch !== "master") || choices.declined(repository.main)) {
        return "kept";
    }
    const exists = (await git(run, root, [...CAUTIOUS, "rev-parse", "--verify", "--quiet", `refs/heads/${DEV}`])) !== undefined;
    const t = texts().dev;
    const move = exists ? t.switch : t.create;
    const stay = t.stay(branch);
    const answer = await ask(t.question(branch), [move, stay]);
    if (answer === stay) {
        choices.decline(repository.main);
        return "kept";
    }
    if (answer !== move) {
        return "cancelled";
    }
    // What is uncommitted goes along, or git refuses.
    const args = exists ? ["switch", DEV] : ["switch", "-c", DEV];
    if ((await git(run, root, args, SWITCHING)) === undefined) {
        return "failed";
    }
    choices.changed(root);
    return "moved";
}
