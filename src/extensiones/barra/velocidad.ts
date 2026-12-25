// Con menos, el dato no es fiable: la respuesta llegó casi de golpe.
const MINIMO_MS = 250;

// Lo que interesa de un mensaje terminado.
export interface Respuesta {
    stopReason?: string;
    usage?: { output?: number };
}

// Los tokens por segundo a los que escribió el modelo su última respuesta. El
// reloj empieza con lo primero que escribe, así que no cuenta lo que tarda en
// leer el mensaje. Una respuesta cortada, con error o que llega de golpe deja
// la medida anterior.
export function crearVelocimetro(ahora: () => number = () => performance.now()) {
    let desde: number | undefined;
    let velocidad: number | null = null;
    return {
        get velocidad() {
            return velocidad;
        },
        empezar() {
            desde = undefined;
        },
        escribir() {
            desde ??= ahora();
        },
        terminar({ stopReason, usage }: Respuesta) {
            const ms = desde === undefined ? 0 : ahora() - desde;
            const tokens = usage?.output ?? 0;
            desde = undefined;
            if (stopReason !== "error" && stopReason !== "aborted" && ms >= MINIMO_MS && tokens > 0) {
                velocidad = tokens / (ms / 1000);
            }
        },
        // Con otro modelo, la medida ya no vale.
        olvidar() {
            desde = undefined;
            velocidad = null;
        },
    };
}
