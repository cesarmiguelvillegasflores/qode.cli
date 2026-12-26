import type { Mode } from "../../shared/mode.ts";

// Lo que pasa en qode.cli mientras dura una lección: qué se ve ahora y qué ha
// hecho ya el usuario. Las lecciones avanzan según esto, no según el orden en
// que pasen las cosas, para ir a la par aunque el usuario se adelante o se
// desvíe.

// Qué tiene delante el usuario: el chat o una pantalla de Pi o de qode.
export type Screen =
    | "chat"
    | "login"
    | "models"
    | "reasoning"
    | "settings"
    | "sessions"
    | "tree"
    | "mcp"
    | "commands"
    | "shortcuts"
    | "permission"
    | "other";

export type Done =
    | { kind: "screen"; screen: Screen }
    // Un mensaje o comando enviado desde el chat.
    | { kind: "sending"; text: string }
    // El agente terminó de responder.
    | { kind: "reply" }
    | { kind: "model" }
    | { kind: "reasoning" };

// Lo que ha hecho el usuario desde que empezó la lección, en orden.
export class History {
    private readonly doneItems: Done[] = [];

    append(done: Done) {
        this.doneItems.push(done);
    }

    saw(screen: Screen) {
        return this.doneItems.some((h) => h.kind === "screen" && h.screen === screen);
    }

    // Si envió algo que empieza así ("" = cualquier cosa).
    sending(prefix = "") {
        return this.sendIndex(prefix) >= 0;
    }

    happened(kind: "reply" | "model" | "reasoning") {
        return this.doneItems.some((h) => h.kind === kind);
    }

    // Si el agente terminó de responder después de un envío que empieza así.
    replyAfterSend(prefix = "") {
        const sending = this.sendIndex(prefix);
        return sending >= 0 && this.doneItems.slice(sending + 1).some((h) => h.kind === "reply");
    }

    private sendIndex(prefix: string) {
        return this.doneItems.findIndex((h) => h.kind === "sending" && h.text.trimStart().startsWith(prefix));
    }
}

// La foto de cada fotograma.
export interface State {
    screen: Screen;
    // El texto del chat (el de la última vez que tuvo el foco).
    chat: string;
    working: boolean;
    mode: Mode;
    history: History;
}
