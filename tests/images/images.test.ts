import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Editor, resetCapabilitiesCache, setCapabilities } from "@earendil-works/pi-tui";
import { setLanguage } from "../../src/shared/language.ts";
import { images } from "../../src/extensions/images/index.ts";
import { isPastedImage, markerAtEnd, markersOf } from "../../src/extensions/images/markers.ts";

afterEach(() => setLanguage("en"));

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const BACKSPACE = "\x7f";

function pasted(t: TestContext) {
    const path = join(tmpdir(), `pi-clipboard-${crypto.randomUUID()}.png`);
    writeFileSync(path, Buffer.from(PNG, "base64"));
    t.after(() => rmSync(path, { force: true }));
    return path;
}

function prepare({ sees = true, messages = [] as string[] } = {}) {
    const eventList = new Map<string, Function>();
    const notices: string[] = [];
    const sentItems: any[] = [];
    const tui: any = { terminal: { rows: 30, columns: 80, write() {} }, fullRedraws: 0, start() {}, requestRender() {}, children: [new Container()] };
    const editor: any = new Editor(tui, { borderColor: (x: string) => x, selectList: {} } as any);
    editor.actionHandlers = new Map();
    editor.onSubmit = () => {};
    const container = new Container();
    container.addChild(editor);
    tui.children.push(container);
    images({
        on: (name: string, f: Function) => eventList.set(name, f),
        sendMessage: async (...data: unknown[]) => void sentItems.push(data),
    } as unknown as ExtensionAPI);
    let widget: { render(width: number): string[] } | undefined;
    const ctx = {
        mode: "tui",
        model: { name: "Model", input: sees ? ["text", "image"] : ["text"] },
        sessionManager: {
            getEntries: () => messages.map((content) => ({ type: "message", message: { role: "user", content } })),
        },
        ui: {
            notify: (a: string) => notices.push(a),
            custom: (f: Function) => void f(tui, {}, {}, () => {}),
            getEditorText: () => editor.getText(),
            setWidget: (_key: string, f: Function) => (widget = f(tui, { fg: (_c: string, text: string) => text })),
        },
    };
    eventList.get("session_start")!({}, ctx);
    return {
        editor, notices, sentItems,
        preview: () => widget!.render(80),
        send: (extra = {}) => eventList.get("input")!({ text: editor.getText(), ...extra }, ctx),
        start: () => eventList.get("before_agent_start")!({}, ctx),
        close: () => eventList.get("session_shutdown")!({}, ctx),
    };
}

test("a pasted image comes out as a marker and goes with the message", async (t) => {
    const p = prepare();
    const [first, another] = [pasted(t), pasted(t)];
    p.editor.insertTextAtCursor(first);
    p.editor.insertTextAtCursor(another);
    p.editor.insertTextAtCursor("what changes?");
    assert.equal(p.editor.getText(), "[Image 1] [Image 2] what changes?");
    const { action, text, images } = await p.send();
    assert.deepEqual([action, text], ["transform", "[Image 1] [Image 2] what changes?"]);
    assert.deepEqual(images, Array(2).fill({ type: "image", data: PNG, mimeType: "image/png" }));
    // The model also knows where they are, only once.
    const { message } = p.start();
    assert.equal(message.display, false);
    assert.ok([first, another].every((path) => message.content.includes(JSON.stringify(path))));
    assert.equal(p.start(), undefined);
});

test("backspace deletes the whole marker, and then the image is not sent", async (t) => {
    const p = prepare();
    p.editor.insertTextAtCursor("mira ");
    p.editor.insertTextAtCursor(pasted(t));
    p.editor.handleInput(BACKSPACE);
    assert.equal(p.editor.getText(), "mira [Image 1]");
    p.editor.handleInput(BACKSPACE);
    assert.equal(p.editor.getText(), "mira ");
    p.editor.handleInput(BACKSPACE);
    assert.equal(p.editor.getText(), "mira");
    assert.equal(await p.send(), undefined);
});

test("everything else is typed and sent as always", async (t) => {
    const p = prepare();
    p.editor.insertTextAtCursor("/tmp/other.png [Image 7]");
    assert.equal(p.editor.getText(), "/tmp/other.png [Image 7]");
    assert.equal(await p.send(), undefined);
    // In a command, the path.
    const path = pasted(t);
    p.editor.setText("!file ");
    p.editor.insertTextAtCursor(path);
    assert.equal(p.editor.getText(), `!file ${path}`);
    // On ending the session it leaves the editor as it was.
    p.close();
    p.editor.setText("");
    p.editor.insertTextAtCursor(path);
    assert.equal(p.editor.getText(), path);
});

test("a model that does not see images gets the path, and it warns", async (t) => {
    setLanguage("es");
    const p = prepare({ sees: false });
    const path = pasted(t);
    p.editor.insertTextAtCursor(path);
    assert.equal(p.editor.getText(), "[Imagen 1] ");
    assert.deepEqual(await p.send(), { action: "transform", text: `${path} ` });
    assert.match(p.notices[0]!, /Model no puede ver imágenes/);
});

test("if the file is gone it says so, and with the agent working warns of the path in the queue", async (t) => {
    const p = prepare();
    const [first, another] = [pasted(t), pasted(t)];
    p.editor.insertTextAtCursor(first);
    p.editor.insertTextAtCursor(another);
    rmSync(first);
    const { images } = await p.send({ streamingBehavior: "steer" });
    assert.equal(images.length, 1);
    assert.match(p.notices[0]!, /\[Image 1\] couldn't be read/);
    assert.deepEqual(p.sentItems[0][1], { deliverAs: "steer" });
    assert.equal(p.start(), undefined);
});

test("on resuming a conversation the count goes on", (t) => {
    const p = prepare({ messages: ["[Imagen 3] y [Image 2]", "nothing"] });
    p.editor.insertTextAtCursor(pasted(t));
    assert.equal(p.editor.getText(), "[Image 4] ");
});

test("recognizes pi's markers and paths", () => {
    assert.deepEqual(markersOf("[Image 2] [Imagen 1] [Image 2] [Image x]"), [2, 1]);
    assert.equal(markerAtEnd("a [Imagen 12]")?.long, 11);
    assert.equal(markerAtEnd("[Image 1] "), undefined);
    assert.equal(isPastedImage("/tmp/a.png", "/tmp"), false);
    assert.equal(isPastedImage(`/other/pi-clipboard-${crypto.randomUUID()}.png`, "/tmp"), false);
});

test("what is being written shows the images it carries", async (t) => {
    const terminal = (images: "kitty" | null) => setCapabilities({ images, trueColor: true, hyperlinks: false });
    terminal(null);
    t.after(resetCapabilitiesCache);
    const p = prepare();
    assert.deepEqual(p.preview(), []);
    p.editor.insertTextAtCursor(pasted(t));
    // It loads the first time it is drawn.
    assert.deepEqual(p.preview(), []);
    await t.waitFor(() => assert.deepEqual(p.preview(), [" ▣ [Image 1] 1×1"]));
    // On kitty, the image itself with its label below.
    terminal("kitty");
    const [image, label] = p.preview();
    assert.ok(image!.includes("\u{10EEEE}"));
    assert.equal(label, " [Image 1] 1×1");
    p.editor.handleInput(BACKSPACE);
    p.editor.handleInput(BACKSPACE);
    assert.deepEqual(p.preview(), []);
});
