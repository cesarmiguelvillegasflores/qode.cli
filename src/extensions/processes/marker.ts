import { delimiter } from "node:path";

// What a command launches inherits its environment variables, even if it detaches with "&",
// nohup or setsid: that is how it is recognized later.

// Which qode launched it and in which project. Everything qode runs inherits it.
const VARIABLE_NAME = "QODE_PROCESS";
// They tell a command apart from what pi runs on its own, like what copies to the clipboard. Pi
// sets the first on the agent's; qode sets the other on the "!" ones.
const OF_AGENT = "PI_SESSION_ID";
const OF_USER = "QODE_COMMAND";
// The number of the bash_background job. qode's children are commands that have not ended,
// except these, which nobody waits for.
const FOR_WORK = "QODE_JOB";

export interface Marker {
    // The qode that launched it.
    qode: number;
    project: string;
    // The bash_background one that launched it.
    job?: number;
}

/** Marks what is run from now on. */
export function mark(environment: NodeJS.ProcessEnv, { qode, project }: Marker) {
    // No spaces or odd letters: macOS shows the variables on a single line.
    environment[VARIABLE_NAME] = `${qode}:${encodeURIComponent(project)}`;
    // Inherited from another qode: this one's is not from that job.
    delete environment[FOR_WORK];
}

/**
 * The variables of a "!" command. They have to reach the shell itself: set inside with
 * `export`, a background loop, which is that shell, was left unrecognized. `programs` is the
 * folder of those pi downloads, which it adds too.
 */
export function userEnvironment(environment: NodeJS.ProcessEnv, programs: string): NodeJS.ProcessEnv {
    return { ...withPrograms(environment, programs), [OF_USER]: "1" };
}

/** Those of a bash_background job, like the ones pi sets in its bash. */
export function jobEnvironment(
    environment: NodeJS.ProcessEnv,
    programs: string,
    { session, job }: { session: string; job: number },
): NodeJS.ProcessEnv {
    return { ...withPrograms(environment, programs), [OF_AGENT]: session, [FOR_WORK]: String(job) };
}

function withPrograms(environment: NodeJS.ProcessEnv, programs: string): NodeJS.ProcessEnv {
    // On Windows it is called "Path".
    const PATH = Object.keys(environment).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
    const folders = (environment[PATH] ?? "").split(delimiter).filter(Boolean);
    const all = folders.includes(programs) ? folders : [programs, ...folders];
    return { ...environment, [PATH]: all.join(delimiter) };
}

/** A command's mark, from its variables, separated by the 0 character. */
export function readMarker(environment: string): Marker | undefined {
    const variableNames = new Map(
        environment.split("\0").map((variableName) => {
            const equal = variableName.indexOf("=");
            return [variableName.slice(0, equal), variableName.slice(equal + 1)];
        }),
    );
    const [, qode, project] = /^(\d+):(.+)$/s.exec(variableNames.get(VARIABLE_NAME) ?? "") ?? [];
    const isCommand = variableNames.has(OF_AGENT) || variableNames.has(OF_USER);
    if (!qode || !project || !isCommand) {
        return undefined;
    }
    const job = Number(variableNames.get(FOR_WORK));
    return { qode: Number(qode), project: decode(project), ...(job > 0 && { job }) };
}

function decode(project: string) {
    try {
        return decodeURIComponent(project);
    } catch {
        // This qode did not set it that way.
        return project;
    }
}
