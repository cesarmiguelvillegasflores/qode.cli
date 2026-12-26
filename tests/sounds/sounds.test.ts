import assert from "node:assert/strict";
import { test } from "node:test";
import { wav } from "../../src/extensions/sounds/chimes.ts";
import { play } from "../../src/extensions/sounds/player.ts";

test("each sound is a different WAV file", () => {
    const ask = wav("ask");
    assert.equal(ask.toString("ascii", 0, 4), "RIFF");
    assert.equal(ask.toString("ascii", 8, 16), "WAVEfmt ");
    assert.equal(ask.readUInt32LE(4), ask.length - 8);
    assert.equal(ask.readUInt32LE(40), ask.length - 44);
    assert.ok(!ask.equals(wav("done")));
});

test("it tries each player of the system, and over SSH leaves it to the bell", async () => {
    const attempt = async (platform: NodeJS.Platform, works: string, env: NodeJS.ProcessEnv = {}) => {
        const tried: string[] = [];
        const run = async (command: string) => {
            tried.push(command);
            return command === works;
        };
        return { played: await play("/a's.wav", { platform, env, run }), tried };
    };
    assert.deepEqual(await attempt("linux", "paplay"), { played: true, tried: ["pw-play", "paplay"] });
    assert.deepEqual(await attempt("linux", ""), { played: false, tried: ["pw-play", "paplay", "aplay"] });
    assert.deepEqual(await attempt("darwin", "afplay"), { played: true, tried: ["afplay"] });
    assert.deepEqual(await attempt("win32", "powershell.exe"), { played: true, tried: ["powershell.exe"] });
    assert.deepEqual(await attempt("linux", "pw-play", { SSH_TTY: "/dev/pts/1" }), { played: false, tried: [] });
});
