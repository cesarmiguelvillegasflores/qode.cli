import { spawn } from "node:child_process";

// Plays a sound file with what the system has.

export interface System {
    platform: NodeJS.Platform;
    env: NodeJS.ProcessEnv;
    // Whether it ran and succeeded.
    run: (command: string, args: string[]) => Promise<boolean>;
}

// A player that hangs is ended.
const LIMIT = 5000;

export function run(command: string, args: string[]) {
    return new Promise<boolean>((resolve) => {
        const child = spawn(command, args, { stdio: "ignore", windowsHide: true, timeout: LIMIT });
        child.on("error", () => resolve(false));
        child.on("exit", (code) => resolve(code === 0));
        // It must not keep qode from exiting.
        child.unref();
    });
}

function players(platform: NodeJS.Platform, path: string): [string, string[]][] {
    if (platform === "darwin") {
        return [["afplay", [path]]];
    }
    if (platform === "win32") {
        const script = `(New-Object Media.SoundPlayer '${path.replaceAll("'", "''")}').PlaySync()`;
        return [["powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script]]];
    }
    // PipeWire, PulseAudio and ALSA.
    return [
        ["pw-play", [path]],
        ["paplay", [path]],
        ["aplay", ["-q", path]],
    ];
}

/** Whether it sounded; if not, what is left is the terminal's bell. */
export async function play(path: string, system: System) {
    // Over SSH a player would sound on the other machine.
    if (system.env["SSH_CONNECTION"] || system.env["SSH_TTY"]) {
        return false;
    }
    for (const [command, args] of players(system.platform, path)) {
        if (await system.run(command, args)) {
            return true;
        }
    }
    return false;
}
