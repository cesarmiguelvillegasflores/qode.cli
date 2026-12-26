import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Programs run without a shell: nothing typed or downloaded is interpreted.

export interface RunOptions {
    cwd?: string | undefined;
    timeout?: number | undefined;
    signal?: AbortSignal | undefined;
    env?: NodeJS.ProcessEnv | undefined;
    // All that has been written so far, each time there is more.
    onOutput?: ((output: string) => void) | undefined;
}

export interface Result {
    // null if it was stopped, by time or by the signal.
    code: number | null;
    stdout: string;
    stderr: string;
}

// The most that is kept of what a program writes.
const MAX_OUTPUT = 4 * 1024 * 1024;

export function run(file: string, args: string[], { cwd, timeout = 60_000, signal, env, onOutput }: RunOptions = {}) {
    return new Promise<Result>((done, fail) => {
        if (signal?.aborted) {
            done({ code: null, stdout: "", stderr: "" });
            return;
        }
        const child = spawn(file, args, { cwd, env: env ?? process.env, stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        let all = "";
        const stop = () => child.kill();
        const timer = setTimeout(stop, timeout);
        signal?.addEventListener("abort", stop, { once: true });
        const end = () => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", stop);
        };
        const collect = (stream: "out" | "err") => (data: Buffer) => {
            if (all.length > MAX_OUTPUT) {
                return;
            }
            const text = String(data);
            all += text;
            if (stream === "out") {
                stdout += text;
            } else {
                stderr += text;
            }
            onOutput?.(all);
        };
        child.stdout.on("data", collect("out"));
        child.stderr.on("data", collect("err"));
        child.stdin.on("error", () => {});
        child.on("error", (error) => {
            end();
            fail(error);
        });
        child.on("close", (code) => {
            end();
            done({ code, stdout, stderr });
        });
    });
}

// pi's own command line, the one of qode's dependency.
export function runPi(args: string[], options: RunOptions = {}) {
    const cli = join(dirname(fileURLToPath(import.meta.resolve("@earendil-works/pi-coding-agent"))), "cli.js");
    if (!existsSync(cli)) {
        return Promise.reject(new Error(`pi was not found at ${cli}`));
    }
    return run(process.execPath, [cli, ...args], options);
}

// What a program said when it failed.
export const complaint = ({ stderr, stdout, code }: Result) =>
    (stderr.trim() || stdout.trim() || `exit code ${code}`).split("\n").slice(-4).join("\n");

export async function runPiOrFail(args: string[], options: RunOptions = {}) {
    const result = await runPi(args, options);
    if (result.code !== 0) {
        throw new Error(complaint(result));
    }
}
