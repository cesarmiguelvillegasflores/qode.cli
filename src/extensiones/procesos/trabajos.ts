// Los comandos que el agente lanza sin esperarlos (bash_background). Aquí se ejecutan y
// se recoge cómo acabaron; `entrega.ts` se encarga de que el agente lo sepa.

import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { truncateTail } from "@earendil-works/pi-coding-agent";
import type { BashOperations } from "@earendil-works/pi-coding-agent";

// Lo que se le cuenta al modelo del final de la salida; el resto lo lee del archivo.
const LINEAS = 30;
const BYTES = 4000;
// Lo que se guarda en memoria para sacarlas.
const COLA = 16 * 1024;

export type Estado = "bien" | "error" | "plazo" | "detenido";

/** Cómo acabó un trabajo. */
export interface Fin {
    id: number;
    comando: string;
    estado: Estado;
    // Sin él, no llegó a salir: venció el plazo o no se pudo ejecutar.
    codigo?: number;
    segundos: number;
    // Las últimas líneas.
    salida: string;
    // El archivo con toda la salida.
    registro: string;
}

export interface Encargo {
    // El que pidió el modelo.
    comando: string;
    // El que se ejecuta, con el prefijo de los ajustes.
    orden: string;
    carpeta: string;
    entorno: (id: number) => NodeJS.ProcessEnv;
    ejecutar: BashOperations["exec"];
    // En segundos.
    plazo?: number;
}

interface EnMarcha {
    control: AbortController;
    // Si la conversación que lo pidió sigue abierta.
    avisa: boolean;
    // Lo terminó el usuario desde el panel.
    detenido: boolean;
}

export class Trabajos {
    private siguiente = 1;
    private readonly enMarcha = new Map<number, EnMarcha>();
    // Los que acaban mientras no hay quien escuche, como durante /reload.
    private pendientes: Fin[] = [];
    private oyente: ((fin: Fin) => void) | undefined;
    private carpeta: string | undefined;

    lanzar({ comando, orden, carpeta, entorno, ejecutar, plazo }: Encargo) {
        // Solo para el usuario: la salida puede tener claves.
        this.carpeta ??= mkdtempSync(join(tmpdir(), "qode-jobs-"));
        const id = this.siguiente++;
        const registro = join(this.carpeta, `job-${id}.log`);
        const archivo = createWriteStream(registro, { mode: 0o600 });
        // Si no se puede escribir, queda lo que se guarda en memoria.
        archivo.on("error", () => {});
        const trabajo: EnMarcha = { control: new AbortController(), avisa: true, detenido: false };
        this.enMarcha.set(id, trabajo);

        const inicio = Date.now();
        let cola: Buffer = Buffer.alloc(0);
        const acabar = async (estado: Estado, codigo?: number, motivo?: string) => {
            await new Promise<void>((listo) => archivo.end(() => listo()));
            this.enMarcha.delete(id);
            // Sin conversación que lo espere, o porque qode se cierra.
            if (!trabajo.avisa || trabajo.control.signal.aborted) {
                return;
            }
            const texto = stripVTControlCharacters(cola.toString("utf8")).replace(/\r\n?/g, "\n").trimEnd();
            const salida = truncateTail(texto, { maxLines: LINEAS, maxBytes: BYTES }).content;
            this.entregar({
                id,
                comando,
                estado: trabajo.detenido ? "detenido" : estado,
                ...(codigo !== undefined && { codigo }),
                segundos: Math.round((Date.now() - inicio) / 1000),
                salida: [salida, motivo].filter(Boolean).join("\n"),
                registro,
            });
        };

        void ejecutar(orden, carpeta, {
            onData: (datos) => {
                archivo.write(datos);
                cola = Buffer.concat([cola, datos]).subarray(-COLA);
            },
            signal: trabajo.control.signal,
            env: entorno(id),
            ...(plazo !== undefined && { timeout: plazo }),
        }).then(
            ({ exitCode }) => acabar(exitCode === 0 ? "bien" : "error", exitCode ?? undefined),
            (error: unknown) => {
                const mensaje = error instanceof Error ? error.message : String(error);
                return mensaje.startsWith("timeout:") ? acabar("plazo") : acabar("error", undefined, mensaje);
            },
        );
        return { id, registro };
    }

    /** Quién se entera de los que acaban; `undefined` mientras no haya nadie. */
    escuchar(oyente: ((fin: Fin) => void) | undefined) {
        this.oyente = oyente;
        if (oyente) {
            this.pendientes.splice(0).forEach(oyente);
        }
    }

    /** La conversación se cerró: siguen en marcha, pero ya no avisan. */
    olvidar() {
        this.pendientes = [];
        for (const trabajo of this.enMarcha.values()) {
            trabajo.avisa = false;
        }
    }

    /** Si el usuario lo termina, para no contarlo como un fallo. */
    detener(id: number, detenido = true) {
        const trabajo = this.enMarcha.get(id);
        if (trabajo) {
            trabajo.detenido = detenido;
        }
    }

    /** Al salir de qode: los termina y borra sus salidas. */
    cerrar() {
        this.olvidar();
        for (const { control } of this.enMarcha.values()) {
            control.abort();
        }
        if (this.carpeta) {
            try {
                rmSync(this.carpeta, { recursive: true, force: true, maxRetries: 3 });
            } catch {
                // En Windows, algo puede tenerla aún abierta: no impide salir.
            }
            this.carpeta = undefined;
        }
    }

    private entregar(fin: Fin) {
        if (this.oyente) {
            this.oyente(fin);
        } else {
            this.pendientes.push(fin);
        }
    }
}
