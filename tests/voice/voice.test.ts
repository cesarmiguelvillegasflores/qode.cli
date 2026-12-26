import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import { voice } from "../../src/extensions/voice/index.ts";
import type { System } from "../../src/extensions/voice/index.ts";
import { RATE, hasSound, recorderFor, secondsOf } from "../../src/extensions/voice/recorder.ts";
import { transcriberFor, voxtypeText } from "../../src/extensions/voice/transcriber.ts";

// A tone as loud as asked for.
function samples(seconds: number, volume: number) {
    const data = Buffer.alloc(Math.round(RATE * seconds) * 2);
    for (let i = 0; i < data.length / 2; i++) {
        data.writeInt16LE(Math.round(Math.sin(i / 5) * volume), i * 2);
    }
    return data;
}

const VOXTYPE = "Loading audio file: \"a.wav\"\nAudio format: 16000 Hz\nProcessing 16000 samples (1.00s)...\n\nadd a test\n";

test("it takes the recorder and the transcriber the system has", () => {
    const has = (...names: string[]) => (command: string) => names.includes(command);
    assert.equal(recorderFor("linux", has("arecord", "parecord"))?.[0], "parecord");
    assert.equal(recorderFor("linux", has("arecord"))?.[0], "arecord");
    assert.equal(recorderFor("darwin", has("ffmpeg"))?.[0], "ffmpeg");
    assert.equal(recorderFor("win32", has("parecord")), undefined);
    const run = async () => "";
    assert.ok(transcriberFor({ has: has("voxtype"), run }));
    assert.ok(transcriberFor({ has: has("whisper"), run }));
    // whisper.cpp does not come with a model.
    assert.equal(transcriberFor({ has: has("whisper-cli"), run }), undefined);
    assert.ok(transcriberFor({ has: has("whisper-cli"), run, model: "m.bin" }));
});

test("only the text is taken from what the transcriber writes", async () => {
    assert.equal(voxtypeText(VOXTYPE).trim(), "add a test");
    const transcribe = transcriberFor({ has: (c) => c === "voxtype", run: async () => `${VOXTYPE}[BLANK_AUDIO] to  it\x1b\n` });
    assert.equal(await transcribe!("a.wav", "/tmp"), "add a test to it");
});

test("silence is told apart from a voice", () => {
    assert.equal(secondsOf(samples(1.5, 0)), 1.5);
    assert.ok(!hasSound(samples(1, 0)));
    assert.ok(!hasSound(samples(1, 100)));
    assert.ok(hasSound(Buffer.concat([samples(1, 0), samples(0.2, 3000)])));
});

function prepare(t: TestContext, { installed = ["parecord", "voxtype"], recorded = samples(1, 3000) } = {}) {
    const state = { text: "note:", notices: [] as string[], recording: false, widget: "" };
    const tui: any = { requestRender() {}, getFocusedComponent: () => editor, children: [new Container()] };
    const editor = {
        actionHandlers: new Map(),
        onSubmit() {},
        render: () => [],
        insertTextAtCursor: (text: string) => (state.text += text),
    };
    const container = new Container();
    container.addChild(editor as never);
    tui.children.push(container);
    let press: (data: string) => unknown = () => undefined;
    const handlers = new Map<string, Function>();
    const system: System = {
        platform: "linux",
        has: (command) => installed.includes(command),
        record: () => {
            state.recording = true;
            return { stop: async () => ((state.recording = false), recorded) };
        },
        run: async () => VOXTYPE,
    };
    voice(
        {
            on: (name: string, f: Function) => handlers.set(name, f),
            registerCommand() {},
            events: { on() {} },
        } as unknown as ExtensionAPI,
        system,
    );
    const ctx = {
        mode: "tui",
        ui: {
            custom: (f: Function) => void f(tui, {}, {}, () => {}),
            onTerminalInput: (f: (data: string) => unknown) => (press = f),
            getEditorText: () => state.text,
            notify: (text: string) => state.notices.push(text),
            setWidget: (_key: string, f?: Function) =>
                (state.widget = f ? f(tui, { fg: (_c: string, text: string) => text }).render(80)[0] : ""),
        },
    };
    handlers.get("session_start")!({}, ctx);
    t.after(() => void handlers.get("session_shutdown")!({}, ctx));
    return { state, press: (data: string) => press(data) };
}

const ALT_M = "\x1bm";

test("Alt+M records, and again writes what was said in the chat", async (t) => {
    const { state, press } = prepare(t);
    assert.deepEqual(press(ALT_M), { consume: true });
    assert.ok(state.recording);
    assert.match(state.widget, /Recording 0:00 · alt\+m to finish/);
    press(ALT_M);
    await t.waitFor(() => assert.equal(state.text, "note: add a test"));
    assert.deepEqual([state.recording, state.widget, state.notices], [false, "", []]);
});

test("esc cancels, and only while recording is it its own", (t) => {
    const { state, press } = prepare(t);
    assert.equal(press("\x1b"), undefined);
    press(ALT_M);
    assert.deepEqual(press("\x1b"), { consume: true });
    assert.deepEqual([state.recording, state.widget, state.text], [false, "", "note:"]);
});

test("silence writes nothing, and without the programs it says how to get them", async (t) => {
    const quiet = prepare(t, { recorded: samples(1, 0) });
    quiet.press(ALT_M);
    quiet.press(ALT_M);
    await t.waitFor(() => assert.match(quiet.state.notices.join(), /Nothing was heard/));
    assert.equal(quiet.state.text, "note:");

    const bare = prepare(t, { installed: [] });
    bare.press(ALT_M);
    assert.ok(!bare.state.recording);
    assert.match(bare.state.notices.join(), /a program to record · a program to transcribe[^]*voxtype setup --download/);
});
