import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { leerMarca } from "../marker.ts";
import type { Marca } from "../marker.ts";
import type { Estados, Sistema } from "./types.ts";

const AYUDANTE = fileURLToPath(new URL("windows.ps1", import.meta.url));
// La primera respuesta tarda: PowerShell arranca y compila.
const PLAZO = 30_000;
// Si un antivirus o una directiva lo impide, insistir no sirve.
const INTENTOS = 3;

export type Preguntar = (pregunta: string) => Promise<unknown>;

// [pid, padre, inicio, pausado]
type Fila = [number, number, number, boolean];

/**
 * Windows no tiene señales ni enseña las variables de otro proceso con un comando. Lo
 * hace `windows.ps1`, que se queda abierto: arrancarlo en cada lectura costaría más.
 */
export function crearWindows(preguntar: Preguntar = crearAyudante()): Sistema {
    const leerEstados = (filas: Fila[]): Estados => {
        const inicios = new Map(filas.map(([pid, , inicio]) => [pid, inicio]));
        return new Map(
            filas.map(([pid, padre, inicio, pausado]) => {
                // Se queda con el número de su padre aunque acabe, y puede tenerlo ya otro más nuevo.
                const esSuPadre = (inicios.get(padre) ?? Infinity) <= inicio;
                return [pid, { padre: esSuPadre ? padre : 0, inicio, desde: inicio, pausado, acabado: false }];
            }),
        );
    };
    return {
        estados: async () => leerEstados((await preguntar("estados")) as Fila[]),
        async marcados() {
            const [filas, entornos] = (await preguntar("marcados")) as [Fila[], [number, string][]];
            const marcas = new Map<number, Marca>();
            for (const [pid, entorno] of entornos) {
                const marca = leerMarca(entorno);
                if (marca) {
                    marcas.set(pid, marca);
                }
            }
            return { estados: leerEstados(filas), marcas };
        },
        async ordenes(pids) {
            if (pids.length === 0) {
                return new Map();
            }
            const ordenes = (await preguntar(`ordenes ${pids.join(" ")}`)) as [number, string][];
            return new Map(ordenes.filter(([, orden]) => orden !== "").map(([pid, orden]) => [pid, separar(orden)]));
        },
        // No hay forma de pedirle a un programa de consola que se cierre: terminar es matarlo.
        avisar: async (pid, senal) =>
            (await preguntar(`${{ SIGSTOP: "parar", SIGCONT: "seguir", SIGTERM: "matar", SIGKILL: "matar" }[senal]} ${pid}`)) ===
            true,
    };
}

// «"C:\Program Files\x.exe" uno "dos tres"». Dentro de comillas, \" es una comilla.
function separar(orden: string) {
    return [...orden.matchAll(/(?:"(?:\\"|[^"])*"?|[^\s"])+/g)].map(([parte]) =>
        parte.replace(/\\"|"/g, (comilla) => (comilla === '"' ? "" : '"')),
    );
}

// Cada pregunta es una línea y su respuesta, otra en JSON. Contesta en orden.
export function crearAyudante(
    programa = "powershell.exe",
    argumentos = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", AYUDANTE],
): Preguntar {
    interface Espera {
        bien: (respuesta: unknown) => void;
        mal: (error: Error) => void;
    }
    let abierto: { proceso: ChildProcess; esperas: Espera[] } | undefined;
    let fallos = 0;

    const abrir = () => {
        if (fallos >= INTENTOS) {
            throw new Error("PowerShell no responde");
        }
        const proceso = spawn(programa, argumentos, { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
        const actual = { proceso, esperas: [] as Espera[] };
        const caer = () => {
            if (abierto === actual) {
                abierto = undefined;
                fallos++;
            }
            actual.esperas.splice(0).forEach(({ mal }) => mal(new Error("PowerShell se cerró")));
        };
        proceso.once("error", caer);
        proceso.once("exit", caer);
        proceso.stdin.on("error", () => {});
        createInterface({ input: proceso.stdout }).on("line", (linea) => {
            const espera = actual.esperas.shift();
            try {
                const respuesta: unknown = JSON.parse(linea);
                fallos = 0;
                espera?.bien(respuesta);
            } catch (error) {
                espera?.mal(error as Error);
            }
        });
        // Que no impida a qode terminar. Al hacerlo se cierra su entrada, y con ella el ayudante.
        proceso.unref();
        for (const canal of [proceso.stdin, proceso.stdout]) {
            (canal as unknown as { unref?: () => void }).unref?.();
        }
        return actual;
    };

    return (pregunta) =>
        new Promise((bien, mal) => {
            const actual = (abierto ??= abrir());
            const reloj = setTimeout(() => actual.proceso.kill(), PLAZO).unref();
            actual.esperas.push({
                bien: (respuesta) => {
                    clearTimeout(reloj);
                    bien(respuesta);
                },
                mal: (error) => {
                    clearTimeout(reloj);
                    mal(error);
                },
            });
            actual.proceso.stdin!.write(`${pregunta}\n`);
        });
}
