import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EDIT_EVENT } from "../../src/shared/files.ts";
import { readUserRules } from "../../src/shared/guides.ts";
import { afterEach, test } from "node:test";
import { INITIAL_MODE, setMode } from "../../src/shared/mode.ts";
import { setTimeout } from "node:timers/promises";
import {
    ExtensionSelectorComponent,
    OAuthSelectorComponent,
    SettingsSelectorComponent,
} from "@earendil-works/pi-coding-agent";
import { COMMAND_EVENT } from "../../src/shared/command.ts";
import { initTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { Menu } from "../../src/shared/menu.ts";
import { LANGUAGE_EVENT, setLanguage } from "../../src/shared/language.ts";
import { scrollX, reserveLeft } from "../../src/shared/side.ts";
import { PERMISSION_EVENT } from "../../src/shared/permission.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../src/shared/zones.ts";
import { help } from "../../src/extensions/help/index.ts";
import type { SpeechBubble } from "../../src/shared/null/bubble.ts";

const CTRL_H = "\x1b[104;5u";
const CTRL_H_REPEATED = "\x1b[104;5:2u";
const LEGACY_CTRL_H = "\x08";
const ENTER = "\r";
const ESC = "\x1b";
// A bit more than a frame of the scene (50 ms).
const FRAME_IMAGE = 70;
// What null takes to return to its place (450 ms) and one more frame.
const TRAVEL = 900;
// What the balloon takes to come out of null (180 ms) and a bit more.
const SPROUT = 230;

// Fake screens: the help only looks at their class.
const screen = <T extends object>(classroom: { prototype: T }, data: object = {}) =>
    Object.assign(Object.create(classroom.prototype) as T, data) as unknown as Component;
const COMMANDS_MENU = screen(Menu, { id: "commands" });
const LOGIN = screen(OAuthSelectorComponent);
const SETTINGS = screen(SettingsSelectorComponent);
// A generic selector of pi, like the first of /login.
const SELECTOR_KIND = screen(ExtensionSelectorComponent);

afterEach(() => {
    setMode(INITIAL_MODE);
    setLanguage("en");
    // The reserve belongs to the process: a lesson left open does not count.
    reserveLeft(0);
});

interface Command {
    description: string;
    handler: (args: string, ctx: unknown) => Promise<void>;
    getArgumentCompletions: (prefix: string) => { value: string }[] | null;
}

function prepare({
    model = "anthropic" as string | undefined,
    mode = "tui",
    skills = ["skill:pdf"],
    // Full screen: pi sends the pointer to the components.
    fullScreen = false,
    // The session already has messages.
    messages = false,
} = {}) {
    const eventList = new Map<string, Function>();
    const fromQode = new Map<string, Function>();
    const commands = new Map<string, Command>();
    const sentItems: { message: { content: string; details: unknown }; options: unknown }[] = [];
    const notices: string[] = [];
    // Where the help says null is, in order.
    const places: string[] = [];
    // What the help asks to open in the editor.
    const edited: string[] = [];
    const overlays: { open: () => boolean; render: () => string[]; component: any; options: any }[] = [];
    let key: Function | undefined;
    let talk: SpeechBubble | undefined;
    let text = "";
    let busy = false;
    const editor = { actionHandlers: new Map(), getText: () => text, onSubmit() {} };
    const status = { focus: editor as unknown };
    const theme = { fg: (_c: string, t: string) => t, bg: (_c: string, t: string) => t, bold: (t: string) => t };
    // Where pi puts the editor and, in its place, its menus.
    const container = new Container();
    container.addChild(editor as unknown as Component);
    const tui = {
        children: [container],
        mode: fullScreen ? "fullscreen" : "regular",
        terminal: { rows: 40, columns: 110 },
        getFocusedComponent: () => status.focus,
        requestRender() {},
        showOverlay(component: { render: (width: number) => string[] }, options: unknown) {
            let removed = false;
            overlays.push({ open: () => !removed, render: () => component.render(110), component, options });
            return { hide: () => (removed = true), setHidden() {} };
        },
    };

    help({
        on: (event: string, f: Function) => eventList.set(event, f),
        events: {
            on: (event: string, f: Function) => fromQode.set(event, f),
            emit: (event: string, data: any) => {
                if (event === NULL_EVENT) {
                    places.push(data.place);
                } else if (event === EDIT_EVENT) {
                    edited.push(data.path);
                }
            },
        },
        getCommands: () => skills.map((name) => ({ name, source: "skill" })),
        registerCommand: (name: string, options: Command) => commands.set(name, options),
        registerMessageRenderer() {},
        sendMessage: (message: never, options: unknown) => void sentItems.push({ message, options }),
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        model: model === undefined ? undefined : { provider: model, id: "sonnet", reasoning: true },
        isIdle: () => !busy,
        sessionManager: { getEntries: () => (messages ? [{ type: "message" }] : []) },
        ui: {
            theme,
            notify: (message: string) => void notices.push(message),
            onTerminalInput: (f: Function) => (key = f),
            custom: (create: Function, options?: { overlayOptions?: unknown }) =>
                new Promise((resolveIt) => {
                    let created: SpeechBubble | undefined;
                    const terminate = (value: unknown) => {
                        // The getTui() overlay also ends right away.
                        if (created !== undefined && created === talk) {
                            talk = undefined;
                        }
                        resolveIt(value);
                    };
                    created = create(tui, theme, undefined, terminate);
                    if (options?.overlayOptions) {
                        talk = created;
                    }
                }),
        },
    };
    eventList.get("session_start")?.({}, ctx);

    const zones = (origin: string, list: unknown[]) => fromQode.get(ZONES_EVENT)?.({ origin, zones: list });
    zones("bar", [
        { id: "qode", row: 0, col: 1, width: 8, height: 1 },
        { id: "model", row: 0, col: 60, width: 20, height: 1 },
    ]);
    zones("chat", [{ id: "editor", row: 35, col: 0, width: 110, height: 3, border: "inside" }]);

    const openOnes = () => overlays.filter((o) => o.open());
    return {
        ctx,
        status,
        editor,
        sentItems,
        notices,
        places,
        edited,
        commands,
        fromQode,
        zones,
        event: (name: string, data: object = {}) => eventList.get(name)?.(data, ctx),
        write: (added: string) => void (text = added),
        // A pi menu in the editor's place, with the focus, and removing it.
        openScreen: (component: Component) => {
            container.children[0] = component;
            status.focus = component;
        },
        closeScreen: () => {
            container.children[0] = editor as unknown as Component;
            status.focus = editor;
        },
        occupy: (value: boolean) => void (busy = value),
        talk: () => talk,
        // What null says, or "" if it is not on screen.
        scene: () => openOnes().flatMap((o) => o.render()).join("\n").replace(/[│╭╮╰╯─◀▁▔▕▏]/g, " ").replace(/\s+/g, " "),
        openOnes,
        press: async (data: string) => {
            const result = key?.(data);
            await setTimeout(FRAME_IMAGE);
            return result;
        },
        inTalk: async (...keys: string[]) => {
            for (const data of keys) {
                talk?.handleInput(data);
            }
            await setTimeout(FRAME_IMAGE);
        },
        wait: () => setTimeout(FRAME_IMAGE),
        // Presses with the pointer a text of null's balloon (press and release).
        click: async (text: string) => {
            const balloon = overlays.find((o) => o.open() && o.component.handleMouse && o.render().some((l) => l.includes(text)));
            assert.ok(balloon, `"${text}" is not there`);
            const lines = balloon.render();
            const y = lines.findIndex((l) => l.includes(text));
            const x = [...lines[y]!].slice(0, lines[y]!.indexOf(text)).length;
            balloon.component.handleMouse({ type: "press", button: "left", x, y });
            const result = balloon.component.handleMouse({ type: "click", button: "left", x, y });
            // null travels to its new place; meanwhile, the balloon is neither seen nor
            // pressed.
            await setTimeout(TRAVEL);
            return result;
        },
    };
}

test("the skills lesson follows what the user does: menu, Tab, sending and reply", async () => {
    const t = prepare();
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    // The replay does not open another.
    assert.deepEqual(await t.press(CTRL_H_REPEATED), { consume: true });
    await t.inTalk(..."what is a skill", ENTER);
    assert.equal(t.talk(), undefined);
    // null comes out of the bar's title to its place.
    await setTimeout(TRAVEL);
    assert.match(t.scene(), /A skill is a recipe/);
    assert.match(t.scene(), /1\/6/);

    // Enter with the chat empty goes on.
    assert.deepEqual(await t.press(ENTER), { consume: true });
    assert.match(t.scene(), /Press Ctrl\+P and type «skill»/);
    // In a waiting step, Enter does nothing.
    assert.equal(await t.press(ENTER), undefined);

    // The command menu opens, with the focus.
    t.status.focus = COMMANDS_MENU;
    t.zones("menu", [
        { id: "menu", row: 5, col: 20, width: 66, height: 25 },
        { id: "command:skill:pdf", row: 9, col: 21, width: 64, height: 1, border: "arrows" },
    ]);
    await t.wait();
    assert.match(t.scene(), /These are your skills/);
    assert.match(t.scene(), /▶/);

    // Tab closes the menu and writes the skill: what was written counts, not the closing.
    t.write("/skill:pdf ");
    t.status.focus = t.editor;
    t.zones("menu", []);
    await t.wait();
    assert.match(t.scene(), /That's it! Now write after it/);

    // Enter with text belongs to the chat; when it empties, it was sent.
    t.write("/skill:pdf extract report.pdf");
    assert.equal(await t.press(ENTER), undefined);
    t.write("");
    t.occupy(true);
    await t.wait();
    assert.match(t.scene(), /reading the skill's instructions/);
    assert.match(t.scene(), /the agent is working/);

    t.occupy(false);
    t.event("agent_end");
    await t.wait();
    assert.match(t.scene(), /Done! Press Ctrl\+H/);
    assert.match(t.scene(), /enter done/);
    await t.press(ENTER);
    // Returns to the bar's title and leaves.
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
});

test("if the menu is closed without choosing, asks to open it again", async () => {
    const t = prepare();
    await t.press(CTRL_H);
    await t.inTalk(..."what is a skill", ENTER);
    await t.press(ENTER);
    t.status.focus = COMMANDS_MENU;
    await t.wait();
    assert.match(t.scene(), /These are your skills/);
    t.status.focus = t.editor;
    await t.wait();
    assert.match(t.scene(), /Press Ctrl\+P again and type «skill»/);
    assert.match(t.scene(), /Press Ctrl\+P/);
});

test("Esc with the chat empty ends; with the agent working it belongs to the agent", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
    t.occupy(true);
    assert.equal(await t.press(ESC), undefined);
    t.occupy(false);
    t.write("hello");
    assert.equal(await t.press(ESC), undefined);
    t.write("");
    assert.deepEqual(await t.press(ESC), { consume: true });
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    // Without a lesson, Esc is pi's.
    assert.equal(await t.press(ESC), undefined);
});

test("pi's events complete the steps; ← goes back to the previous explanation", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("reasoning", t.ctx);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Press Shift\+↑/);
    t.event("thinking_level_select", { level: "high" });
    await t.wait();
    assert.match(t.scene(), /The level changes color up here/);
    // ← goes back to the previous explanation; the step of changing it is already done and is
    // skipped by itself.
    await t.press("\x1b[D");
    assert.match(t.scene(), /Up here, next to the model/);
    await t.press(ENTER);
    assert.match(t.scene(), /The level changes color/);
    // → skips a step even if it is not done.
    await t.press("\x1b[C");
    assert.match(t.scene(), /Done!/);
});

test("the changed model appears in what null says", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.press(ENTER);
    assert.match(t.scene(), /Right now sonnet is answering you/);
    t.event("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.wait();
    assert.match(t.scene(), /Right now opus/);
});

test("without a model, the lessons that use the agent warn; the others start", async () => {
    const t = prepare({ model: "unknown" });
    await t.commands.get("help")!.handler("agent", t.ctx);
    assert.match(t.notices[0]!, /\/login/);
    assert.equal(t.openOnes().length, 0);
    await t.commands.get("help")!.handler("provider", t.ctx);
    await t.wait();
    assert.match(t.scene(), /The provider is the company/);
    // Without skills, the lesson does not need the agent.
    const noSkills = prepare({ model: "unknown", skills: [] });
    await noSkills.commands.get("help")!.handler("skills", noSkills.ctx);
    await noSkills.wait();
    assert.match(noSkills.scene(), /A skill is a recipe/);
});

test("closing the session removes the lesson", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("sessions", t.ctx);
    await t.wait();
    assert.ok(t.openOnes().length > 0);
    t.event("session_shutdown");
    assert.equal(t.openOnes().length, 0);
});

test("asking something else sends the question to the model", async () => {
    const t = prepare();
    t.occupy(true);
    await t.press(CTRL_H);
    await t.inTalk("\x1b[A", ENTER, ..."what is git", ENTER);
    assert.deepEqual(t.sentItems[0]?.options, { triggerTurn: true, deliverAs: "followUp" });
    assert.deepEqual(t.sentItems[0]?.message.details, { kind: "question", text: "what is git" });
    assert.match(t.sentItems[0]!.message.content, /asks: what is git/);
});

test("0x08 with text in the editor is backspace", async () => {
    const t = prepare();
    t.write("hello");
    assert.equal(await t.press(LEGACY_CTRL_H), undefined);
    assert.equal(t.talk(), undefined);
    t.write("");
    assert.deepEqual(await t.press(LEGACY_CTRL_H), { consume: true });
    assert.ok(t.talk());
});

test("outside the editor the key goes on its way", async () => {
    const t = prepare();
    t.status.focus = {};
    assert.equal(await t.press(CTRL_H), undefined);
    assert.equal(await t.press("\x10"), undefined);
});

test("/help completes the topics and warns of unknown ones", async () => {
    const t = prepare();
    const help = t.commands.get("help")!;
    assert.deepEqual(help.getArgumentCompletions("s")?.map(({ value }) => value), ["sessions", "subagents", "skills"]);
    assert.equal(help.getArgumentCompletions("skills"), null);
    // Also a topic on its own, though another starts the same: Enter must not take that one.
    assert.equal(help.getArgumentCompletions("context"), null);
    await help.handler("nothing", t.ctx);
    assert.match(t.notices[0]!, /Unknown topic "nothing"/);
});

test("/help guides reads a guide in a panel and returns to the list", async () => {
    // The reader draws Markdown with pi's theme.
    initTheme("dark", false);
    const t = prepare();
    const done = t.commands.get("help")!.handler("guides", t.ctx);
    await t.wait();
    await t.inTalk(ENTER);
    await t.wait();
    // The reader takes the list's place.
    const reader = t.talk() as unknown as { render: (width: number) => string[] };
    assert.match(reader.render(100).join("\n"), /The fixed rules[^]*Read only[^]*How to work on every request/);
    await t.inTalk(ESC);
    // The balloon grows out of null again.
    await setTimeout(TRAVEL);
    const list = t.talk()!;
    assert.match(list.render(list.options.width as number).join("\n"), /The fixed rules[^]*Explorer[^]*‹ Back/);
    await t.inTalk(ESC, ESC, ESC);
    await done;
    assert.equal(t.talk(), undefined);
});

test("/help my-rules creates the file with what it is for and opens it", async (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-help-"));
    const previous = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = folder;
    t.after(() => {
        if (previous === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = previous;
        rmSync(folder, { recursive: true, force: true });
    });
    const prepared = prepare();
    await prepared.commands.get("help")!.handler("my-rules", prepared.ctx);
    const path = join(folder, "qode-rules.md");
    assert.deepEqual(prepared.edited, [path]);
    assert.match(readFileSync(path, "utf8"), /^<!--\nYour own rules/);
    // Nothing of it is sent until the user writes.
    assert.equal(readUserRules(path), undefined);
});

test("/help without an interface warns and the command changes language", async () => {
    const t = prepare({ mode: "print" });
    await t.commands.get("help")!.handler("", t.ctx);
    assert.match(t.notices[0]!, /interactive mode/);
    setLanguage("es");
    t.fromQode.get(LANGUAGE_EVENT)!("es");
    assert.match(t.commands.get("help")!.description, /^Pedir/);
});

test("in the tools lesson, null explains the permission and moves aside to the top", async () => {
    setMode("manual");
    const t = prepare();
    await t.commands.get("help")!.handler("tools", t.ctx);
    await t.press(ENTER);
    await t.press(ENTER);
    // The mode; it is already in manual, so it does not ask to change it.
    await t.press(ENTER);
    t.write("create prueba.txt");
    await t.press(ENTER);
    t.write("");
    await t.wait();
    assert.match(t.scene(), /it has to write to your disk/);
    // The permission question opens below, with the focus.
    t.fromQode.get(PERMISSION_EVENT)!({ status: "question", tool: "write" });
    t.status.focus = {};
    await t.wait();
    assert.match(t.scene(), /This is a permission request for write/);
    t.fromQode.get(PERMISSION_EVENT)!({ status: "answered", tool: "write" });
    t.status.focus = t.editor;
    await t.wait();
    assert.match(t.scene(), /That's how you stay in control/);
});

test("during the lesson the menus move aside to leave room for null", async () => {
    const t = prepare();
    assert.equal(scrollX(66, 110), 0);
    await t.commands.get("help")!.handler("commands", t.ctx);
    await t.wait();
    assert.ok(scrollX(66, 110) > 0);
    await t.press(ESC);
    await setTimeout(TRAVEL);
    assert.equal(scrollX(66, 110), 0);
});

test("without room beside the chat, null comes out of the bar's title and returns to it", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    // It appears on the title, top left, and travels from there.
    const nullAtStart = t.openOnes().find((o) => o.render().some((l) => l.includes("██▄")));
    assert.ok(nullAtStart);
    await t.wait();
    await t.press(ESC);
    // It returns to the title before leaving.
    assert.ok(t.openOnes().length > 0);
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
});

test("null comes out of its place beside the chat and returns to it, without being seen twice", async () => {
    const t = prepare({ messages: true });
    t.zones("chat", [
        { id: "null", row: 35, col: 1, width: 7, height: 4 },
        { id: "editor", row: 35, col: 10, width: 100, height: 3, border: "inside" },
    ]);
    await t.commands.get("help")!.handler("model", t.ctx);
    // The first thing it says from its place, without moving.
    await t.wait();
    assert.deepEqual(t.places, []);
    assert.match(t.scene(), /The model is the AI brain/);
    // To point at the model in the bar, it comes out.
    await t.press(ENTER);
    assert.deepEqual(t.places, ["leaving"]);
    await setTimeout(TRAVEL);
    await t.press(ESC);
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    assert.deepEqual(t.places, ["leaving", "outside", "returning", "at-home"]);
});

const BESIDE_CHAT = { id: "null", row: 35, col: 1, width: 7, height: 4 };

test("the balloon comes out of null, which stays beside the chat, and on choosing talks from there", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT, { id: "editor", row: 35, col: 10, width: 100, height: 3, border: "inside" }]);
    await t.press(CTRL_H);
    await setTimeout(SPROUT);
    const balloon = t.talk()!;
    const lines = balloon.render(balloon.options.width as number);
    // Stuck to null's row, with the tail over it.
    assert.equal((balloon.options.row as number) + lines.length, BESIDE_CHAT.row);
    assert.equal((balloon.options.col as number) + lines.at(-1)!.indexOf("▼"), 4);
    // null has not moved.
    assert.deepEqual(t.places, []);
    await t.inTalk(..."is an mcp", ENTER);
    assert.match(t.scene(), /MCP/);
    assert.deepEqual(t.places, []);
    // Towards the chat, which is what the next step points at.
    await t.press(ENTER);
    assert.equal(t.places[0], "leaving");
});

test("closing the balloon leaves null in its place", async () => {
    const t = prepare();
    await t.press(CTRL_H);
    await t.inTalk(ESC);
    assert.equal(t.talk(), undefined);
    assert.deepEqual(t.places, []);
    assert.equal(t.openOnes().length, 0);
});

test("in a lesson, the balloon comes out of where null floats and the next one starts there", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT]);
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.press(ENTER);
    await setTimeout(TRAVEL);
    const before = t.places.length;
    void t.commands.get("help")!.handler("", t.ctx);
    await setTimeout(SPROUT);
    // null points at the model, in the bar: the balloon hangs from it, with the tail towards
    // it.
    const balloon = t.talk()!;
    assert.match(balloon.render(balloon.options.width as number)[0]!, /▲/);
    assert.ok((balloon.options.row as number) < 20);
    // It goes quiet: its other balloon no longer says anything of the lesson.
    assert.doesNotMatch(t.scene(), /Right now sonnet/);
    // The first step points at nothing: null returns to its place and talks from there.
    await t.inTalk(..."is an mcp", ENTER);
    assert.deepEqual(t.places.slice(before), ["at-home", "returning"]);
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "at-home");
    assert.match(t.scene(), /MCP/);
});

test("at null's place, the balloon does not cover a chat of several lines or a permission", async () => {
    const t = prepare();
    t.zones("chat", [BESIDE_CHAT, { id: "editor", row: 30, col: 10, width: 100, height: 8, border: "inside" }]);
    await t.commands.get("help")!.handler("model", t.ctx);
    await t.wait();
    const balloon = t.openOnes().find((o) => o.render().some((l) => l.includes("AI brain")))!;
    assert.equal(balloon.options.row + balloon.render().length, 30);
    // The permission question comes out below: null moves aside to the top.
    t.fromQode.get(PERMISSION_EVENT)!({ status: "question", tool: "write" });
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "outside");
    t.fromQode.get(PERMISSION_EVENT)!({ status: "answered", tool: "write" });
    await setTimeout(TRAVEL);
    assert.equal(t.places.at(-1), "at-home");
});

test("closing the balloon halfway through a lesson continues it", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    void t.commands.get("help")!.handler("", t.ctx);
    await setTimeout(SPROUT);
    await t.inTalk(ESC);
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
});

test("on the last step, closing the balloon or asking sends null to its place", async () => {
    for (const keys of [[ESC], ["\x1b[A", ENTER, "x", ENTER]]) {
        const t = prepare();
        await t.commands.get("help")!.handler("compaction", t.ctx);
        await setTimeout(TRAVEL);
        for (let i = 0; i < 3; i++) {
            await t.press(ENTER);
        }
        await t.press(CTRL_H);
        await t.inTalk(...keys);
        assert.equal(t.places.at(-1), "returning");
        await setTimeout(TRAVEL);
        assert.equal(t.openOnes().length, 0);
        assert.equal(t.sentItems.length, keys.length > 1 ? 1 : 0);
    }
});

test("from the cover, the balloon waits for null to arrive beside the chat", async () => {
    const t = prepare();
    t.fromQode.get(CHAT_EVENT)!({ status: "opening" });
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    assert.equal(t.talk(), undefined);
    t.fromQode.get(CHAT_EVENT)!({ status: "open" });
    await t.wait();
    assert.ok(t.talk());
});

test("/login opens the provider list: null explains it and goes on when it closes", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Type \/login and press Enter/);
    // Pi opens the list at once: the chat is never seen empty.
    t.write("/login");
    assert.equal(await t.press(ENTER), undefined);
    // First it asks how to sign in, with a generic selector.
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    assert.match(t.scene(), /press Esc when you're done looking/);
    // Then, the provider list: it is still /login.
    t.openScreen(LOGIN);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    t.write("");
    t.closeScreen();
    await t.wait();
    assert.match(t.scene(), /Your keys are saved/);
});

test("if they get ahead, null catches up: the list seen before already counts", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    // While null is still explaining, they open and close /login on their own.
    t.openScreen(LOGIN);
    await t.wait();
    t.closeScreen();
    await t.wait();
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Your keys are saved/);
});

test("if they open something the lesson did not expect, null comments on it and then goes on", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    assert.match(t.scene(), /The model is the AI brain/);
    t.openScreen(SETTINGS);
    await t.wait();
    assert.match(t.scene(), /These are qode\.cli's settings/);
    t.closeScreen();
    await t.wait();
    assert.match(t.scene(), /The model is the AI brain/);
});

test("changing model before null asks also counts", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    t.event("model_select", { model: { id: "opus", provider: "anthropic" } });
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /opus answers you now/);
});

test("a command run from the command menu also says which screen it opens", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    t.status.focus = COMMANDS_MENU;
    await t.wait();
    t.fromQode.get(COMMAND_EVENT)!({ name: "login" });
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
});

test("a generic selector without a recent command is another screen", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("model", t.ctx);
    await setTimeout(TRAVEL);
    t.openScreen(SELECTOR_KIND);
    await t.wait();
    assert.match(t.scene(), /I'll wait here until you close this/);
});

test("with a menu open, Ctrl+H passes the keyboard to null to skip or exit, and gives it back", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    t.openScreen(LOGIN);
    await t.wait();
    assert.match(t.scene(), /This is where you connect a provider/);
    assert.match(t.scene(), /ctrl\+h to skip or exit the lesson/);
    // Without the keyboard, the arrows and Esc are the menu's.
    assert.equal(await t.press("\x1b[C"), undefined);
    assert.equal(await t.press(ESC), undefined);
    // Ctrl+H gives it to null: the balloon says so.
    assert.deepEqual(await t.press(CTRL_H), { consume: true });
    assert.match(t.scene(), /esc exit · ctrl\+h back to qode\.cli/);
    // The rest does not reach the menu.
    assert.deepEqual(await t.press("x"), { consume: true });
    // → skips the step, even if the list is still open.
    assert.deepEqual(await t.press("\x1b[C"), { consume: true });
    assert.match(t.scene(), /Your keys are saved/);
    // Ctrl+H gives it back.
    await t.press(CTRL_H);
    assert.match(t.scene(), /ctrl\+h to skip or exit the lesson/);
    assert.equal(await t.press("x"), undefined);
    // And again, to exit with Esc.
    await t.press(CTRL_H);
    assert.deepEqual(await t.press(ESC), { consume: true });
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    // Without a lesson, Esc is the menu's again.
    assert.equal(await t.press(ESC), undefined);
});

test("on the last step, Ctrl+H opens the topics to learn something else", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("compaction", t.ctx);
    await setTimeout(TRAVEL);
    await t.press(ENTER);
    await t.press(ENTER);
    await t.press(ENTER);
    assert.match(t.scene(), /Done!/);
    assert.equal(t.talk(), undefined);
    await t.press(CTRL_H);
    assert.ok(t.talk());
});

test("in full screen, the balloon's buttons are pressed even if a menu has the keyboard", async () => {
    const t = prepare({ fullScreen: true });
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    // The footer's "enter next" goes on.
    assert.deepEqual(await t.click("enter next"), { handled: true });
    assert.match(t.scene(), /Up here|You're using/);
    await t.click("enter next");
    t.write("/login");
    await t.press(ENTER);
    t.openScreen(LOGIN);
    await setTimeout(TRAVEL);
    // With the list open, the footer offers buttons instead of keys.
    assert.match(t.scene(), /skip · exit · ctrl\+h use the keys/);
    await t.click("skip");
    assert.match(t.scene(), /This is the list of providers/);
    // The keys one passes the keyboard to null; again, gives it back.
    await t.click("ctrl+h use the keys");
    assert.match(t.scene(), /esc exit · ctrl\+h back to qode\.cli/);
    await t.click("ctrl+h back to qode.cli");
    // Exiting leaves the list open.
    await t.click("exit");
    await setTimeout(TRAVEL);
    assert.equal(t.openOnes().length, 0);
    assert.equal(t.status.focus, LOGIN);
});

test("outside full screen there are no buttons: the footer only explains the keys", async () => {
    const t = prepare();
    await t.commands.get("help")!.handler("provider", t.ctx);
    await setTimeout(TRAVEL);
    const balloon = t.openOnes().find((o) => o.render().some((l) => l.includes("enter next")))!;
    const lines = balloon.render();
    const y = lines.findIndex((l) => l.includes("enter next"));
    assert.equal(balloon.component.handleMouse({ type: "click", button: "left", x: lines[y]!.indexOf("enter"), y }), undefined);
});
