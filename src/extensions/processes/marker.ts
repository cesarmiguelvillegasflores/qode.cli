import { delimiter } from "node:path";

// Lo que lanza un comando hereda sus variables de entorno, aunque se separe de él
// con «&», nohup o setsid: así se reconoce después.

// Qué qode lo lanzó y en qué proyecto. La hereda todo lo que ejecuta qode.
const VARIABLE_NAME = "QODE_PROCESS";
// Distinguen un comando de lo que Pi ejecuta por su cuenta, como lo que copia al
// portapapeles. La primera la pone Pi en los del agente; la otra, qode en los de «!».
const OF_AGENT = "PI_SESSION_ID";
const OF_USER = "QODE_COMMAND";
// El número del trabajo de bash_background. Los hijos de qode son comandos que no han
// acabado, menos estos, que ya no espera nadie.
const FOR_WORK = "QODE_JOB";

export interface Marker {
    // El qode que lo lanzó.
    qode: number;
    project: string;
    // El de bash_background que lo lanzó.
    job?: number;
}

/** Marca lo que se ejecute desde ahora. */
export function mark(environment: NodeJS.ProcessEnv, { qode, project }: Marker) {
    // Sin espacios ni letras raras: macOS enseña las variables en una sola línea.
    environment[VARIABLE_NAME] = `${qode}:${encodeURIComponent(project)}`;
    // Heredado de otro qode: lo de este no es de aquel trabajo.
    delete environment[FOR_WORK];
}

/**
 * Las variables de un comando de «!». Tienen que llegarle al propio shell: puestas dentro
 * con `export`, un bucle en segundo plano, que es ese shell, quedaba sin reconocer.
 * `programas` es la carpeta de los que descarga Pi, que él también añade.
 */
export function userEnvironment(environment: NodeJS.ProcessEnv, programs: string): NodeJS.ProcessEnv {
    return { ...withPrograms(environment, programs), [OF_USER]: "1" };
}

/** Las de un trabajo de bash_background, como las que Pi pone en su bash. */
export function jobEnvironment(
    environment: NodeJS.ProcessEnv,
    programs: string,
    { session, job }: { session: string; job: number },
): NodeJS.ProcessEnv {
    return { ...withPrograms(environment, programs), [OF_AGENT]: session, [FOR_WORK]: String(job) };
}

function withPrograms(environment: NodeJS.ProcessEnv, programs: string): NodeJS.ProcessEnv {
    // En Windows se llama «Path».
    const PATH = Object.keys(environment).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
    const folders = (environment[PATH] ?? "").split(delimiter).filter(Boolean);
    const all = folders.includes(programs) ? folders : [programs, ...folders];
    return { ...environment, [PATH]: all.join(delimiter) };
}

/** La marca de un comando, según sus variables, separadas por el carácter 0. */
export function readMarker(environment: string): Marker | undefined {
    const variableNames = new Map(
        environment.split("\0").map((variableName) => {
            const equal = variableName.indexOf("=");
            return [variableName.slice(0, equal), variableName.slice(equal + 1)];
        }),
    );
    const [, qode, project] = /^(\d+):(.+)$/s.exec(variableNames.get(VARIABLE_NAME) ?? "") ?? [];
    const isCommand = variableNames.has(OF_AGENT) || variableNames.has(OF_USER);
    if (!qode || !project || !isCommand) {
        return undefined;
    }
    const job = Number(variableNames.get(FOR_WORK));
    return { qode: Number(qode), project: decode(project), ...(job > 0 && { job }) };
}

function decode(project: string) {
    try {
        return decodeURIComponent(project);
    } catch {
        // No la puso así este qode.
        return project;
    }
}
