// Lo que lanza un comando hereda sus variables de entorno, aunque se separe de él
// con «&», nohup o setsid: así se reconoce después.

// Qué qode lo lanzó y en qué proyecto. La hereda todo lo que ejecuta qode.
const VARIABLE = "QODE_PROCESO";
// Distinguen un comando de lo que Pi ejecuta por su cuenta, como lo que copia al
// portapapeles. La primera la pone Pi en los del agente; la otra, qode en los de «!».
const DEL_AGENTE = "PI_SESSION_ID";
const DEL_USUARIO = "QODE_COMANDO";

export interface Marca {
    // El qode que lo lanzó.
    qode: number;
    proyecto: string;
}

/** Marca lo que se ejecute desde ahora. */
export function marcar(entorno: NodeJS.ProcessEnv, { qode, proyecto }: Marca) {
    entorno[VARIABLE] = `${qode}:${proyecto}`;
}

/**
 * Las variables de un comando de «!». Tienen que llegarle al propio shell: puestas dentro
 * con `export`, un bucle en segundo plano, que es ese shell, quedaba sin reconocer.
 * `programas` es la carpeta de los que descarga Pi, que él también añade.
 */
export function entornoDelUsuario(entorno: NodeJS.ProcessEnv, programas: string): NodeJS.ProcessEnv {
    const carpetas = (entorno["PATH"] ?? "").split(":").filter(Boolean);
    const PATH = (carpetas.includes(programas) ? carpetas : [programas, ...carpetas]).join(":");
    return { ...entorno, PATH, [DEL_USUARIO]: "1" };
}

/** La marca de un comando, según su `/proc/<pid>/environ`. */
export function leerMarca(entorno: string): Marca | undefined {
    const variables = new Map(
        entorno.split("\0").map((variable) => {
            const igual = variable.indexOf("=");
            return [variable.slice(0, igual), variable.slice(igual + 1)];
        }),
    );
    const [, qode, proyecto] = /^(\d+):(.+)$/s.exec(variables.get(VARIABLE) ?? "") ?? [];
    const esComando = variables.has(DEL_AGENTE) || variables.has(DEL_USUARIO);
    return qode && proyecto && esComando ? { qode: Number(qode), proyecto } : undefined;
}
