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

// Lo que el saludo se queda como poco: después, cualquier tecla lo quita.
const MIN_GREETING = 1500;

export interface Options {
    tui: TUI;
    topic: () => Theme;
    // La primera vez, null se forma en espiral y saluda; `alSaludar`, cuando ya lo hizo.
    // Después está en su sitio desde el principio.
    greet: boolean;
    onGreet: () => void;
    // La respuesta según llega; undefined si no hay modelo.
    query: (requested: Ask, signal: AbortSignal) => AsyncIterable<string> | undefined;
    requestsOf: (path: string) => Request[];
    // Dura más que la vista: repetir una explicación no gasta.
    memoryEntry: MemoryEntry;
}

// Lo que null necesita de la vista donde está.
export interface Host {
    // Su sitio junto a la lista, si cabe.
    home: () => Zone | undefined;
    // Trae esas filas del archivo a la vista y las resalta.
    highlight: (span: Span | undefined) => void;
    // Dónde quedaron.
    zoneOf: (span: Span) => Zone;
    redraw: () => void;
}

// De qué se habla.
export interface Subject {
    picked: Selectable;
    lines: readonly DiffLine[];
    pointed: Span | undefined;
    // El primer cambio, junto al que piensa si no hay nada señalado.
    change: Span | undefined;
}

type Status =
    | { kind: "greeting"; from: number | undefined }
    // Dice algo que no es una explicación: que falta un modelo o que falló.
    | { kind: "notice"; text: string; retry: boolean }
    | { kind: "clouds"; parts: Part[]; i: number; ended: boolean }
    | { kind: "question"; before: Extract<Status, { kind: "clouds" }> };

type Action = "follow" | "goBack" | "terminate" | "ask" | "retry";

// null en la vista de cambios: aparece, se ofrece y explica un archivo o lo señalado en
// nubes, junto a las filas de las que habla. Mientras lo hace, las teclas son suyas.
export class Guide {
    private readonly o: Options;
    private readonly host: Host;
    private scene: Scene | undefined;
    // Sin estado, null está en su sitio, llegando a él o marchándose.
    private status: Status | undefined;
    private subject: Subject | undefined;
    // Lo último que se le preguntó, para reintentarlo.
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

    /** Si toca, null se forma en espiral. Hay que llamarla con la vista ya en pantalla. */
    appear() {
        if (this.status?.kind === "greeting") {
            this.exit(true);
        }
    }

    /** Explica algo: las teclas son de null. */
    get talking() {
        return this.status !== undefined && this.status.kind !== "greeting";
    }

    /** null en miniatura en su sitio, con su tecla: `ancho` columnas. */
    drawHome(width: number): string[] {
        const { tui } = this.o;
        const topic = this.o.topic();
        const t = texts();
        const beside = ["", topic.fg("muted", t.query), topic.fg("dim", NULL_KEY), ""];
        return miniDrawing(process.env).map((line, i) => {
            // Si está fuera, queda su hueco.
            const nullValue = this.scene ? " ".repeat(visibleWidth(line)) : paintWith(tui, topic, "logo", line);
            return width >= 7 + 2 + t.query.length ? `${nullValue}  ${beside[i] ?? ""}` : nullValue;
        });
    }

    /** Explica un archivo, o lo señalado en él. */
    explain(subject: Subject) {
        if (this.status?.kind === "greeting") {
            // Sin esperar al saludo: ya sabe para qué está.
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

    /** Cualquier tecla; false si no es para null. */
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

    /** null deja de explicar y vuelve a su sitio. */
    terminate() {
        this.requested?.abort();
        this.requested = undefined;
        this.closeBalloon();
        this.status = undefined;
        this.host.highlight(undefined);
        this.scene?.goBack();
        this.host.redraw();
    }

    /** Lo quita todo en el acto. */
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

    // De lo que habla ahora o, mientras piensa, lo que va a explicar.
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
            // Lo que ya se está leyendo no se mueve.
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

    // Lo que se le pide al modelo.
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

    // null sale de su sitio, si no está ya fuera.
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
        // Si habla del archivo entero, se queda junto a lo que se le pidió explicar.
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
