import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

// Turns a recording into text with a program of the computer: nothing is sent anywhere.

export type Run = (command: string, args: string[]) => Promise<string>;
export type Transcriber = (file: string, folder: string) => Promise<string>;

// The first time, a model may be downloaded.
const LIMIT = 5 * 60_000;

export const run: Run = (command, args) =>
    new Promise((resolve, reject) => {
        execFile(command, args, { timeout: LIMIT, maxBuffer: 1 << 22, windowsHide: true }, (error, stdout) =>
            error ? reject(error) : resolve(stdout),
        );
    });

// Voxtype tells what it does before the text, which comes after "Processing … samples".
export function voxtypeText(output: string) {
    const lines = output.split("\n");
    return lines.slice(lines.findLastIndex((line) => line.startsWith("Processing ")) + 1).join("\n");
}

// Without the notes whisper writes for what is not speech, and on one line.
function clean(text: string) {
    return text
        .replace(/\[[A-Z_ ]+\]/g, "")
        .replace(/\p{Cc}|\s+/gu, " ")
        .replace(/ {2,}/g, " ")
        .trim();
}

export interface Tools {
    has: (command: string) => boolean;
    run: Run;
    // The model file of whisper.cpp, which does not come with one.
    model?: string | undefined;
}

/** Voxtype, whisper.cpp or OpenAI's whisper: the first that is ready. */
export function transcriberFor({ has, run, model }: Tools): Transcriber | undefined {
    if (has("voxtype")) {
        return async (file) => clean(voxtypeText(await run("voxtype", ["transcribe", file])));
    }
    if (has("whisper-cli") && model) {
        return async (file) =>
            clean(await run("whisper-cli", ["-m", model, "-f", file, "-l", "auto", "--no-timestamps", "--no-prints"]));
    }
    if (has("whisper")) {
        return async (file, folder) => {
            const options = ["--model", "base", "--output_format", "txt", "--output_dir", folder, "--fp16", "False"];
            await run("whisper", [file, ...options]);
            return clean(await readFile(join(folder, `${basename(file, ".wav")}.txt`), "utf8"));
        };
    }
    return undefined;
}
