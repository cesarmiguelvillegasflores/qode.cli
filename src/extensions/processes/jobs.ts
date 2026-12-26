// Los comandos que el agente lanza sin esperarlos (bash_background). Aquí se ejecutan y
// se recoge cómo acabaron; `entrega.ts` se encarga de que el agente lo sepa.

import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { truncateTail } from "@earendil-works/pi-coding-agent";
import type { BashOperations } from "@earendil-works/pi-coding-agent";

// Lo que se le cuenta al modelo del final de la salida; el resto lo lee del archivo.
const LINES = 30;
const BYTES = 4000;
// Lo que se guarda en memoria para sacarlas.
const TAIL = 16 * 1024;

export type Status = "ok" | "error" | "deadline" | "stopped";

/** Cómo acabó un trabajo. */
export interface JobEnd {
    id: number;
    command: string;
    status: Status;
    // Sin él, no llegó a salir: venció el plazo o no se pudo ejecutar.
    code?: number;
    seconds: number;
    // Las últimas líneas.
    output: string;
    // El archivo con toda la salida.
    log: string;
}

export interface Assignment {
    // El que pidió el modelo.
    command: string;
    // El que se ejecuta, con el prefijo de los ajustes.
    shellCommand: string;
    folder: string;
    environment: (id: number) => NodeJS.ProcessEnv;
    execute: BashOperations["exec"];
    // En segundos.
    deadline?: number;
}

interface Underway {
    control: AbortController;
    // Si la conversación que lo pidió sigue abierta.
    notifies: boolean;
    // Lo terminó el usuario desde el panel.
    stopped: boolean;
}

export class Jobs {
    private next = 1;
    private readonly underway = new Map<number, Underway>();
    // Los que acaban mientras no hay quien escuche, como durante /reload.
    private pendingOnes: JobEnd[] = [];
    private subscriber: ((end: JobEnd) => void) | undefined;
    private folder: string | undefined;

    launch({ command, shellCommand, folder, environment, execute, deadline }: Assignment) {
        // Solo para el usuario: la salida puede tener claves.
        this.folder ??= mkdtempSync(join(tmpdir(), "qode-jobs-"));
        const id = this.next++;
        const log = join(this.folder, `job-${id}.log`);
        const file = createWriteStream(log, { mode: 0o600 });
        // Si no se puede escribir, queda lo que se guarda en memoria.
        file.on("error", () => {});
        const job: Underway = { control: new AbortController(), notifies: true, stopped: false };
        this.underway.set(id, job);

        const start = Date.now();
        let queue: Buffer = Buffer.alloc(0);
        const finish = async (status: Status, code?: number, reason?: string) => {
            await new Promise<void>((ready) => file.end(() => ready()));
            this.underway.delete(id);
            // Sin conversación que lo espere, o porque qode se cierra.
            if (!job.notifies || job.control.signal.aborted) {
                return;
            }
            const text = stripVTControlCharacters(queue.toString("utf8")).replace(/\r\n?/g, "\n").trimEnd();
            const output = truncateTail(text, { maxLines: LINES, maxBytes: BYTES }).content;
            this.deliver({
                id,
                command,
                status: job.stopped ? "stopped" : status,
                ...(code !== undefined && { code }),
                seconds: Math.round((Date.now() - start) / 1000),
                output: [output, reason].filter(Boolean).join("\n"),
                log,
            });
        };

        void execute(shellCommand, folder, {
            onData: (data) => {
                file.write(data);
                queue = Buffer.concat([queue, data]).subarray(-TAIL);
            },
            signal: job.control.signal,
            env: environment(id),
            ...(deadline !== undefined && { timeout: deadline }),
        }).then(
            ({ exitCode }) => finish(exitCode === 0 ? "ok" : "error", exitCode ?? undefined),
            (error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                return message.startsWith("timeout:") ? finish("deadline") : finish("error", undefined, message);
            },
        );
        return { id, log };
    }

    /** Quién se entera de los que acaban; `undefined` mientras no haya nadie. */
    listen(subscriber: ((end: JobEnd) => void) | undefined) {
        this.subscriber = subscriber;
        if (subscriber) {
            this.pendingOnes.splice(0).forEach(subscriber);
        }
    }

    /** La conversación se cerró: siguen en marcha, pero ya no avisan. */
    forget() {
        this.pendingOnes = [];
        for (const job of this.underway.values()) {
            job.notifies = false;
        }
    }

    /** Si el usuario lo termina, para no contarlo como un fallo. */
    stop(id: number, stopped = true) {
        const job = this.underway.get(id);
        if (job) {
            job.stopped = stopped;
        }
    }

    /** Al salir de qode: los termina y borra sus salidas. */
    close() {
        this.forget();
        for (const { control } of this.underway.values()) {
            control.abort();
        }
        if (this.folder) {
            try {
                rmSync(this.folder, { recursive: true, force: true, maxRetries: 3 });
            } catch {
                // En Windows, algo puede tenerla aún abierta: no impide salir.
            }
            this.folder = undefined;
        }
    }

    private deliver(end: JobEnd) {
        if (this.subscriber) {
            this.subscriber(end);
        } else {
            this.pendingOnes.push(end);
        }
    }
}
