import type { Theme } from "@earendil-works/pi-coding-agent";
import { Key, isKeyRelease, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { TUI } from "@earendil-works/pi-tui";
import { currentMode } from "../../shared/mode.ts";
import { Scene } from "../../shared/null/scene.ts";
import type { Stage } from "../../shared/null/scene.ts";
import { GAP } from "../../shared/null/balloon.ts";
import { findContainer, focusedComponent, isEditor } from "../../shared/tui.ts";
import type { Pose } from "../../shared/null/motion.ts";
import type { NullPlace, Zone } from "../../shared/zones.ts";
import { History } from "./state.ts";
import type { State, Done, Screen } from "./state.ts";
import { Script } from "./script.ts";
import type { Info, Lesson } from "./lessons.ts";
import { screenOf, commandScreen } from "./screen.ts";
import { reaction } from "./reactions.ts";
import { lessonTexts } from "./lesson-texts.ts";

export interface ClassroomOptions {
    tui: TUI;
    topic: () => Theme;
    lesson: Lesson;
    // May change while it lasts: the model, the last tool…
    info: Info;
    // A zone of the screen by its id (or a prefix ending in ":").
    zone: (id: string) => Zone | undefined;
    // Where null comes from and goes back to.
    home: () => Zone | undefined;
    // Where it talks from without moving, next to the chat, if it fits there: it with the chat
    // beside it (Stage.atHome).
    besideChat: () => Zone | undefined;
    // If null is already out (from the previous lesson), where it starts from.
    from?: Pose;
    announce: (place: NullPlace) => void;
    // Whether the agent is not working: then Esc belongs to the lesson.
    agentStopped: () => boolean;
    onFinish: () => void;
}

type Consumption = { consume: true } | undefined;

// What each part of each footer does when pressed with the pointer, in the order they appear
// ("enter next · ← back · esc exit").
export type FooterAction = "skip" | "goBack" | "exit" | "keyboard";
type FooterKey =
    | "continueFooter"
    | "finalFooter"
    | "waitFooter"
    | "agentFooter"
    | "typedChatFooter"
    | "menuFooter"
    | "menuMouseFooter"
    | "controlFooter";
export const ACTIONS: Record<FooterKey, readonly (FooterAction | undefined)[]> = {
    continueFooter: ["skip", "goBack", "exit"],
    finalFooter: ["skip", "goBack"],
    waitFooter: [undefined, "skip", "exit"],
    agentFooter: [undefined, "skip"],
    typedChatFooter: [undefined, "skip"],
    menuFooter: ["keyboard"],
    menuMouseFooter: ["skip", "exit", "keyboard"],
    controlFooter: ["skip", "goBack", "exit", "keyboard"],
};

// How long a command's screen may take to open.
const RECENT = 3000;

// A lesson under way: null floats over the screen (Scene) while the user uses qode.cli for
// real. On each frame it looks at which screen is open and what is in the chat, notes it in the
// history and the script skips what is already done. It does not take the keys: it only uses
// Enter, →, ← and Esc with the chat empty.
export class Classroom {
    private readonly o: ClassroomOptions;
    private readonly script: Script;
    private readonly scene: Scene;
    private readonly history = new History();
    private screen: Screen = "chat";
    private chat = "";
    // What was in the chat when Enter was pressed: if it empties or a screen opens (as with
    // /login), it was sent.
    private pending: string | undefined;
    // Pi is asking something below (a permission).
    private asking = false;
    // null has the keyboard.
    private control = false;
    // null stays quiet where it is while the user chooses in the talk, which comes out of it:
    // the lesson does not watch the screen or handle keys.
    private silent = false;
    // The last command run that opens a known screen, and the screen attributed to a generic
    // selector while it lasts.
    private lastCommand: { screen: Screen; when: number } | undefined;
    private context: Screen | undefined;

    constructor(options: ClassroomOptions) {
        this.o = options;
        this.script = new Script(options.lesson.steps);
        this.scene = new Scene({
            tui: options.tui,
            topic: options.topic,
            stage: () => this.stage(),
            home: options.home,
            ...(options.from && { from: options.from }),
            announce: options.announce,
            onClose: options.onFinish,
            onPress: (action) => this.press(action as FooterAction),
        });
        this.scene.update();
    }

    get opened() {
        return this.scene.opened;
    }

    // Whether null has the keyboard (Ctrl+H): the keys belong to the lesson even with a menu
    // open.
    get controlling() {
        return this.control;
    }

    // On the last step, which invites pressing Ctrl+H to learn something else.
    get inClosing() {
        return this.script.num >= this.script.steps.length - 1;
    }

    // Where null is floating, so the talk comes out of it; nothing if it is in its place.
    get pose() {
        return this.scene.pose;
    }

    // The lesson ended and null is heading to its place.
    get returning() {
        return this.scene.returning;
    }

    silence() {
        this.control = false;
        this.silent = true;
        this.scene.update();
    }

    // The lesson goes on where it was.
    talk() {
        this.silent = false;
        this.scene.update();
    }

    // Ctrl+H: passes the keyboard from qode.cli to null, or gives it back.
    toggleControl() {
        this.control = !this.control;
        this.change(() => {});
    }

    // A button of the balloon, pressed with the pointer: does the same as its key, without
    // taking focus from the open menu.
    press(action: FooterAction) {
        if (this.scene.returning) {
            return;
        }
        if (action === "exit") {
            this.terminate();
        } else if (action === "keyboard") {
            this.toggleControl();
        } else {
            // Skipping an explaining step is the same as going on.
            this.change(() => (action === "goBack" ? this.script.back() : this.script.skip()));
        }
    }

    // The keys, before pi. Only those belonging to the lesson are consumed.
    key(data: string): Consumption {
        if (isKeyRelease(data) || this.scene.returning || this.silent) {
            return undefined;
        }
        if (this.control) {
            return this.controlKey(data);
        }
        const editor = focusedComponent(this.o.tui);
        if (!isEditor(editor)) {
            return undefined;
        }
        const empty = editor.getText().trim() === "";
        if (matchesKey(data, Key.enter)) {
            if (!empty) {
                this.pending = editor.getText();
                return undefined;
            }
            if (this.script.isManual) {
                return this.change(() => this.script.follow());
            }
            return undefined;
        }
        if (!empty) {
            return undefined;
        }
        if (matchesKey(data, Key.escape)) {
            // With the agent working, Esc stops it, as always.
            if (!this.o.agentStopped()) {
                return undefined;
            }
            this.terminate();
            return { consume: true };
        }
        if (matchesKey(data, Key.right)) {
            return this.change(() => this.script.skip());
        }
        if (matchesKey(data, Key.left) && this.script.isManual) {
            return this.change(() => this.script.back());
        }
        return undefined;
    }

    // With the keyboard, null handles Enter or → (next), ← (back) and Esc (exit), and keeps the
    // rest so they do not reach the menu or the chat by accident. Ctrl+H, which gives it back,
    // is handled by index.ts.
    private controlKey(data: string): { consume: true } {
        if (matchesKey(data, Key.escape)) {
            this.terminate();
            return { consume: true };
        }
        if (matchesKey(data, Key.enter) || matchesKey(data, Key.right)) {
            return this.change(() => (this.script.isManual ? this.script.follow() : this.script.skip()));
        }
        if (matchesKey(data, Key.left)) {
            return this.change(() => this.script.back());
        }
        return { consume: true };
    }

    // What pi announces: model changes, the end of a reply…
    pointAt(done: Done) {
        this.history.append(done);
        this.change(() => {});
    }

    // The command menu runs a command (without the slash).
    command(name: string) {
        this.rememberCommand(name);
    }

    // The permissions extension asks or receives the answer.
    ask(asking: boolean) {
        this.asking = asking;
        this.change(() => {});
    }

    // Finishes: null goes back to its place and returns the keyboard.
    terminate() {
        this.control = false;
        this.scene.goBack();
    }

    // Removes everything at once.
    close() {
        this.scene.close();
    }

    private status(): State {
        return {
            screen: this.screen,
            chat: this.chat,
            working: !this.o.agentStopped(),
            mode: currentMode(),
            history: this.history,
        };
    }

    private change(make: () => unknown): { consume: true } {
        make();
        // Outside the current frame: goBack() and update() draw.
        queueMicrotask(() => {
            if (this.silent) {
                return;
            }
            this.script.advance(this.status());
            if (this.script.ended) {
                this.scene.goBack();
            } else {
                this.scene.update();
            }
        });
        return { consume: true };
    }

    private rememberCommand(text: string) {
        const screen = commandScreen(text);
        this.lastCommand = screen && { screen, when: Date.now() };
    }

    // A screen that is not recognized by its class is that of the command just run, if it opens
    // one: the first of /login is a generic selector. Valid until returning to the chat.
    private withContext(screen: Screen): Screen {
        if (screen === "chat") {
            this.context = undefined;
            return screen;
        }
        if (screen !== "other") {
            return screen;
        }
        if (this.lastCommand && Date.now() - this.lastCommand.when < RECENT) {
            this.context = this.lastCommand.screen;
            this.lastCommand = undefined;
        }
        return this.context ?? "other";
    }

    // What is in front: the chat, a pi screen in the editor's place, a qode menu with focus or
    // a permission question.
    private readScreen(): Screen {
        if (this.asking) {
            return "permission";
        }
        const focusTarget = focusedComponent(this.o.tui);
        if (isEditor(focusTarget)) {
            return "chat";
        }
        const inPlace = findContainer(this.o.tui)?.children[0];
        if (inPlace && !isEditor(inPlace)) {
            return screenOf(inPlace);
        }
        return focusTarget ? screenOf(focusTarget) : "chat";
    }

    // On each frame: notes what changed.
    private observe() {
        const focusTarget = focusedComponent(this.o.tui);
        if (isEditor(focusTarget)) {
            const text = focusTarget.getText();
            if (this.pending !== undefined && text.trim() === "") {
                this.sent();
            } else if (this.pending !== undefined && text !== this.pending) {
                // Enter only accepted a suggestion.
                this.pending = undefined;
            }
            this.chat = text;
        }
        const current = this.readScreen();
        // A command that opens a screen, like /login, was sent too.
        if (this.pending !== undefined && current !== "chat") {
            this.sent();
        }
        const screen = this.withContext(current);
        if (screen !== this.screen) {
            if (screen === "chat" || this.screen === "chat") {
                // A menu opened after null: it has to get back in front.
                queueMicrotask(() => this.scene.inFront());
            }
            this.screen = screen;
            if (screen !== "chat") {
                this.history.append({ kind: "screen", screen });
            }
        }
        this.script.advance(this.status());
        if (this.script.ended) {
            queueMicrotask(() => this.scene.goBack());
        }
    }

    private sent() {
        const text = this.pending!;
        this.history.append({ kind: "sending", text });
        this.pending = undefined;
        this.rememberCommand(text);
    }

    private stage(): Stage {
        if (this.silent) {
            return { text: "", footer: { help: "", counter: "" }, quiet: true };
        }
        this.observe();
        const { steps } = this.script;
        const index = Math.min(this.script.num, steps.length - 1);
        const step = steps[index]!;
        const status = this.status();
        const t = lessonTexts();
        // Only the steps that make sense with what has happened count: of two alternatives
        // ("watch what it does" or "when you type…") one comes out.
        const valid = steps.filter((other, i) => i === index || other.onlyIf?.(status) !== false);
        const num = valid.indexOf(step) + 1;
        const total = `${valid.length}/${valid.length}`;
        // With the keyboard, the user drives the lesson: null says the step, it does not
        // comment on the screen (which invites closing it with Esc, which now exits).
        const comment = this.control ? undefined : reaction(step, this.o.info, status);
        const withMouse = this.o.tui.mode === "fullscreen";
        const settingKey: FooterKey = this.control
            ? "controlFooter"
            : // In a menu the keys are its own: Ctrl+H passes them to null (or,
              // with the pointer, it is pressed in the balloon).
              this.screen !== "chat"
              ? withMouse
                  ? "menuMouseFooter"
                  : "menuFooter"
              : comment
                ? "waitFooter"
                : this.script.isManual
                  ? // With something typed, Enter sends it instead of going on.
                    status.chat.trim() !== ""
                      ? "typedChatFooter"
                      : num === valid.length
                        ? "finalFooter"
                        : "continueFooter"
                  : status.working
                    ? "agentFooter"
                    : "waitFooter";
        const help = t[settingKey];
        // The long ones (in a menu, with the keyboard) are split in two lines if they do not
        // fit: they do not count for the width, so as not to widen every balloon.
        const footers = [t.continueFooter, t.finalFooter, t.waitFooter, t.agentFooter, t.typedChatFooter];
        const base: Stage = {
            ...(this.control && { highlighted: true }),
            text: comment ?? step.text(this.o.info, status),
            footer: {
                help,
                ...(withMouse && { actions: ACTIONS[settingKey] }),
                counter: `${num}/${valid.length}`,
                // The same in every step, so the balloon does not change.
                width: Math.max(...footers.map(visibleWidth)) + GAP + visibleWidth(total),
            },
        };
        // Pi's question goes below: null moves out of the way.
        if (this.screen === "permission") {
            return { ...base, place: "up" };
        }
        // What the step points at, unless null is commenting on something else.
        const zone = !comment && step.zone ? this.o.zone(step.zone) : undefined;
        if (this.screen !== "chat") {
            // Beside the menu, without covering it; menus shift right to make room for it. If
            // it is not known where it is, below.
            const menu = this.o.zone("menu");
            if (menu) {
                return { ...base, ...(zone && { zone }), beside: menu };
            }
            const { rows, columns } = this.o.tui.terminal;
            return { ...base, ...(zone && { zone }), next: { id: "abajo", row: rows, col: 0, width: columns, height: 0 } };
        }
        if (zone) {
            return { ...base, zone };
        }
        // With nothing to point at, it talks from its place; if it does not fit, above.
        const atHome = this.o.besideChat();
        return atHome ? { ...base, atHome } : { ...base, place: "up" };
    }
}
