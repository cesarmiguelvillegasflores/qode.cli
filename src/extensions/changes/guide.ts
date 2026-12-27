import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { OverlayHandle, TUI } from "@earendil-works/pi-tui";
import { CHANGES_KEY, NULL_KEY } from "../../shared/shortcuts.ts";
import type { Request } from "../../shared/edits.ts";
import { currentLanguage } from "../../shared/language.ts";
import { SpeechBubble } from "../../shared/null/bubble.ts";
import { Scene } from "../../shared/null/scene.ts";
import type { Stage } from "../../shared/null/scene.ts";
import { poseZone } from "../../shared/null/motion.ts";
import { miniDrawing } from "../../shared/null/size.ts";
import { paintWith } from "../../shared/roles.ts";
import { noQuestions } from "../../shared/tui.ts";
import type { Zone } from "../../shared/zones.ts";
import type { Ask } from "./query.ts";
import type { DiffLine } from "./diff.ts";
import { PartsReader, createRequest } from "./explanation.ts";
import type { Part } from "./explanation.ts";
import type { Selectable } from "./list.ts";
import { Question } from "./question.ts";
import type { MemoryEntry } from "./recall.ts";
import { texts } from "./texts.ts";
import type { Span } from "./viewer.ts";

// The least time the greeting stays: after it, any key removes it.
const MIN_GREETING = 1500;

export interface Options {
    tui: TUI;
    topic: () => Theme;
    // The first time, null forms from a spiral and greets; `onGreet`, once it has. From then on
    // it is in its place from the start.
    greet: boolean;
    onGreet: () => void;
    // The reply as it arrives; undefined if there is no model.
    query: (requested: Ask, signal: AbortSignal) => AsyncIterable<string> | undefined;
    requestsOf: (path: string) => Request[];
    // Outlives the view: repeating an explanation costs nothing.
    memoryEntry: MemoryEntry;
}

// What null needs from the view it is in.
export interface Host {
    // Its place beside the list, if it fits.
    home: () => Zone | undefined;
    // Brings those rows of the file into view and highlights them.
    highlight: (span: Span | undefined) => void;
    // Where they ended up.
    zoneOf: (span: Span) => Zone;
    redraw: () => void;
}

// What is being talked about.
export interface Subject {
    picked: Selectable;
    lines: readonly DiffLine[];
    pointed: Span | undefined;
    // The first change, next to which it thinks when nothing is pointed at.
    change: Span | undefined;
}

type Status =
    | { kind: "greeting"; from: number | undefined }
    // Says something that is not an explanation: that a model is missing or that it failed.
    | { kind: "notice"; text: string; retry: boolean }
    | { kind: "clouds"; parts: Part[]; i: number; ended: boolean }
    | { kind: "question"; before: Extract<Status, { kind: "clouds" }> };

type Action = "follow" | "goBack" | "terminate" | "ask" | "retry";

// null in the changes view: it appears, offers itself and explains a file or the selection in
// clouds, next to the rows it is talking about. While it does, the keys are its own.
export class Guide {
    private readonly o: Options;
    private readonly host: Host;
    private scene: Scene | undefined;
    // Without a state, null is in its place, on its way there or leaving.
    private status: Status | undefined;
    private subject: Subject | undefined;
    // The last thing it was asked, to retry it.
    private question: { text: string; before: string } | undefined;
    private requested: AbortController | undefined;
    private balloon: OverlayHandle | undefined;
    private closed = false;

    constructor(options: Options, host: Host) {
        this.o = options;
        this.host = host;
        if (options.greet) {
            this.status = { kind: "greeting", from: undefined };
        }
    }

    /**
     * If it is time, null forms from a spiral. Must be called with the view already on screen.
     */
    appear() {
        if (this.status?.kind === "greeting") {
            this.exit(true);
        }
    }

    /** Explains something: the keys are null's. */
    get talking() {
        return this.status !== undefined && this.status.kind !== "greeting";
    }

    /** null in miniature in its place, with its key: `width` columns. */
    drawHome(width: number): string[] {
        const { tui } = this.o;
        const topic = this.o.topic();
        const t = texts();
        const beside = ["", topic.fg("muted", t.query), topic.fg("dim", NULL_KEY), ""];
        return miniDrawing(process.env).map((line, i) => {
            // If it is out, its gap remains.
            const nullValue = this.scene ? " ".repeat(visibleWidth(line)) : paintWith(tui, topic, "logo", line);
            return width >= 7 + 2 + t.query.length ? `${nullValue}  ${beside[i] ?? ""}` : nullValue;
        });
    }

    /** Explains a file, or what is selected in it. */
    explain(subject: Subject) {
        if (this.status?.kind === "greeting") {
            // Without waiting for the greeting: it already knows what it is for.
            this.o.onGreet();
        }
        this.subject = subject;
        this.question = undefined;
        const knownValue = this.o.memoryEntry.find(this.compose(subject));
        if (knownValue) {
            this.present({ kind: "clouds", parts: [...knownValue], i: 0, ended: true });
        } else {
            void this.ask();
        }
    }

    /** Any key; false if it is not for null. */
    key(data: string): boolean {
        const { status } = this;
        if (status?.kind === "greeting") {
            if (status.from !== undefined && Date.now() - status.from >= MIN_GREETING) {
                this.terminate();
            }
            return false;
        }
        if (!status || matchesKey(data, CHANGES_KEY)) {
            return false;
        }
        const keys = getKeybindings();
        if (keys.matches(data, "tui.select.cancel")) {
            this.make("terminate");
        } else if (keys.matches(data, "tui.select.confirm") || matchesKey(data, "right")) {
            this.make(status.kind === "notice" && status.retry ? "retry" : "follow");
        } else if (matchesKey(data, "left")) {
            this.make("goBack");
        } else if (matchesKey(data, "p")) {
            this.make("ask");
        }
        return true;
    }

    /** null stops explaining and goes back to its place. */
    terminate() {
        this.requested?.abort();
        this.requested = undefined;
        this.closeBalloon();
        this.status = undefined;
        this.host.highlight(undefined);
        this.scene?.goBack();
        this.host.redraw();
    }

    /** Removes everything at once. */
    close() {
        this.closed = true;
        this.requested?.abort();
        this.closeBalloon();
        this.scene?.close();
    }

    private make(action: Action) {
        const { status } = this;
        if (action === "terminate" || status?.kind === "greeting") {
            this.terminate();
        } else if (action === "retry") {
            void this.ask();
        } else if (status?.kind === "notice") {
            this.terminate();
        } else if (status?.kind === "clouds") {
            const { parts, i, ended } = status;
            const isLast = i >= parts.length - 1;
            if (action === "goBack") {
                this.present({ ...status, i: Math.max(0, i - 1) });
            } else if (action === "ask") {
                if (ended && isLast) {
                    this.openQuestion(status);
                }
            } else if (!isLast) {
                this.present({ ...status, i: i + 1 });
            } else if (ended) {
                this.terminate();
            }
        }
    }

    private present(status: Status) {
        this.status = status;
        if (status.kind === "clouds") {
            this.host.highlight(this.spanOf(status));
        } else {
            this.host.highlight(undefined);
        }
        this.exit(false);
        this.host.redraw();
    }

    // What it is talking about now or, while thinking, what it is about to explain.
    private spanOf({ parts, i }: Extract<Status, { kind: "clouds" }>) {
        return parts.length === 0 ? (this.subject?.pointed ?? this.subject?.change) : parts[i]?.span;
    }

    private async ask() {
        const { subject, question } = this;
        if (!subject) {
            return;
        }
        this.requested?.abort();
        const requested = new AbortController();
        this.requested = requested;
        const parts: Part[] = [];
        const put = (newOnes: readonly Part[], ended: boolean) => {
            const { status } = this;
            if (status?.kind !== "clouds" || (newOnes.length === 0 && !ended)) {
                return;
            }
            const first = parts.length === 0;
            parts.push(...newOnes);
            const added = { ...status, parts, ended };
            // What is already being read does not move.
            if (first) {
                this.present(added);
            } else {
                this.status = added;
            }
        };
        const t = texts();
        try {
            const drafted = this.compose(subject, question);
            const reply = this.o.query(drafted, requested.signal);
            if (!reply) {
                this.present({ kind: "notice", text: t.noModel, retry: false });
                return;
            }
            this.present({ kind: "clouds", parts, i: 0, ended: false });
            const reader = new PartsReader(subject.lines.length);
            for await (const chunk of reply) {
                if (requested.signal.aborted) {
                    return;
                }
                put(reader.append(chunk), false);
            }
            const lastOnes = reader.terminate();
            if (requested.signal.aborted) {
                return;
            }
            if (parts.length + lastOnes.length === 0) {
                throw new Error(t.noReply);
            }
            put(lastOnes, true);
            if (!question) {
                this.o.memoryEntry.save(drafted, parts);
            }
        } catch (error) {
            if (!requested.signal.aborted) {
                const reason = error instanceof Error ? error.message : String(error);
                this.present({ kind: "notice", text: t.nullFails(reason.slice(0, 160)), retry: true });
            }
        }
    }

    // What the model is asked.
    private compose({ picked, lines, pointed }: Subject, question?: { text: string; before: string }) {
        return createRequest({
            file: picked.file,
            lines,
            pointed,
            requests: this.o.requestsOf(picked.path),
            question,
            language: currentLanguage(),
        });
    }

    private openQuestion(before: Extract<Status, { kind: "clouds" }>) {
        const { tui } = this.o;
        const theme = this.o.topic();
        this.status = { kind: "question", before };
        const balloon = new SpeechBubble({
            tui,
            nullValue: () => (this.scene?.pose ? poseZone(this.scene.pose) : (this.host.home() ?? MIDDLE)),
            border: (text) => theme.fg("borderAccent", text),
            content: new Question({
                theme,
                send: (text) => {
                    this.closeBalloon();
                    this.question = { text, before: before.parts.map((part) => part.text).join("\n") };
                    void this.ask();
                },
                close: () => {
                    this.closeBalloon();
                    this.present(before);
                },
            }),
        });
        const handle = tui.showOverlay(balloon, balloon.options);
        this.balloon = {
            ...handle,
            hide: () => {
                balloon.dispose();
                handle.hide();
            },
        };
    }

    private closeBalloon() {
        this.balloon?.hide();
        this.balloon = undefined;
    }

    // null leaves its place, if it is not already out.
    private exit(appearance: boolean) {
        if (this.closed || (this.scene && !this.scene.returning)) {
            return;
        }
        this.scene?.close();
        const { tui, topic } = this.o;
        const scene = new Scene({
            tui,
            topic,
            stage: () => this.stage(),
            home: this.host.home,
            appearance,
            visible: noQuestions(tui),
            onPress: (action) => this.make(action as Action),
            onClose: () => {
                if (this.scene === scene) {
                    this.scene = undefined;
                    this.host.redraw();
                }
            },
        });
        this.scene = scene;
    }

    private stage(): Stage {
        const { status, scene } = this;
        const t = texts();
        const quiet = { text: "", footer: { help: "", counter: "" }, quiet: true };
        if (!status) {
            return quiet;
        }
        switch (status.kind) {
            case "greeting":
                if (!scene?.appearing && status.from === undefined) {
                    status.from = Date.now();
                    this.o.onGreet();
                }
                return { text: t.greeting, footer: { help: t.greetingFooter, counter: "", actions: ["terminar"] } };
            case "notice":
                return {
                    text: status.text,
                    footer: status.retry
                        ? { help: t.retryFooter, counter: "", actions: ["reintentar", "terminar"] }
                        : { help: t.noticeFooter, counter: "", actions: ["terminar"] },
                };
            case "question":
                return quiet;
            case "clouds":
                return this.cloud(status);
        }
    }

    private cloud(status: Extract<Status, { kind: "clouds" }>): Stage {
        const { parts, i, ended } = status;
        const t = texts();
        // If it talks about the whole file, it stays next to what it was asked to explain.
        const span = this.spanOf(status) ?? this.subject?.pointed ?? this.subject?.change;
        const next = span && { zone: this.host.zoneOf(span), noFrame: true };
        const part = parts[i];
        if (!part) {
            return { text: t.thinking, footer: { help: t.thinkingFooter, counter: "", actions: ["terminar"] }, ...next };
        }
        const isLast = i === parts.length - 1;
        const chunks: [string, Action | undefined][] = [
            isLast ? (ended ? [t.askIt, "ask"] : [t.isWaiting, undefined]) : [t.follow, "follow"],
            ...(i > 0 ? [[t.back, "goBack"] as [string, Action]] : []),
            [t.exit, "terminate"],
        ];
        return {
            text: part.text,
            footer: {
                help: chunks.map(([text]) => text).join(" · "),
                counter: `${i + 1}/${ended ? parts.length : "…"}`,
                actions: chunks.map(([, action]) => action),
            },
            highlighted: true,
            ...next,
        };
    }
}

const MIDDLE: Zone = { id: "null", row: 1, col: 1, width: 1, height: 1 };
