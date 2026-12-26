import { basename, win32 } from "node:path";
import type { ProcessInfo } from "../../shared/processes.ts";
import type { Marker } from "./marker.ts";
import { SHELLS } from "./platforms/shells.ts";
import type { Status, Statuses, System } from "./platforms/types.ts";

interface Data extends Status {
    pid: number;
    args: string[];
    job?: number;
}

/**
 * Los comandos de este proyecto que siguen en segundo plano, el más antiguo primero.
 * De los que lanzan otros, como npm, solo el de arriba. También los que dejó un qode
 * ya cerrado.
 */
export async function readProcesses(project: string, system: System): Promise<ProcessInfo[]> {
    const { statuses, markers } = await system.marked();
    const ours = [...extend(statuses, markers)].filter(
        ([pid, marker]) =>
            marker.project === project &&
            !statuses.get(pid)!.finished &&
            (marker.job !== undefined || !inForeground(pid, marker, statuses)),
    );
    const orderList = await system.orderList(ours.map(([pid]) => pid));
    const theirItems = ours.flatMap(([pid, marker]): Data[] => {
        const args = orderList.get(pid);
        // El número de un trabajo solo significa algo en el qode que lo lanzó.
        const job = marker.qode === process.pid ? marker.job : undefined;
        return args ? [{ pid, ...statuses.get(pid)!, args, ...(job && { job }) }] : [];
    });
    const childrenOf = (pid: number) => theirItems.filter(({ parent }) => parent === pid);
    return theirItems
        .filter(({ parent }) => !theirItems.some(({ pid }) => pid === parent))
        .sort((a, b) => a.start - b.start || a.pid - b.pid)
        .map((data) => ({
            pid: data.pid,
            start: data.start,
            command: describe(data, childrenOf, project),
            from: data.from,
            isPaused: data.isPaused,
            ...(data.job && { job: data.job }),
        }));
}

// Es de un comando también lo que lanzó y lo de su grupo, aunque no se les vea la marca.
function extend(statuses: Statuses, markers: ReadonlyMap<number, Marker>) {
    const all = new Map([...markers].filter(([pid]) => statuses.has(pid)));
    const groups = new Map<number, Marker>();
    const theirs = statuses.get(process.pid)?.group;
    for (const [pid, marker] of all) {
        const group = statuses.get(pid)!.group;
        // Nunca el del propio qode: metería lo que no es de un comando.
        if (group !== undefined && group !== theirs) {
            groups.set(group, marker);
        }
    }
    const childList = new Map<number, number[]>();
    for (const [pid, { parent, group }] of statuses) {
        childList.set(parent, [...(childList.get(parent) ?? []), pid]);
        const marker = group === undefined ? undefined : groups.get(group);
        if (marker && !all.has(pid)) {
            all.set(pid, marker);
        }
    }
    // Crece mientras se recorre.
    for (const [pid, marker] of all) {
        for (const child of childList.get(pid) ?? []) {
            if (!all.has(child)) {
                all.set(child, marker);
            }
        }
    }
    return all;
}

// Si cuelga del qode que lo lanzó, su comando aún no ha acabado.
function inForeground(pid: number, { qode }: Marker, statuses: Statuses) {
    const seenItems = new Set<number>();
    for (let current = pid; current > 1 && !seenItems.has(current); ) {
        if (current === qode) {
            return true;
        }
        seenItems.add(current);
        const status = statuses.get(current);
        if (!status) {
            // Acaba de terminar: se sabrá en la próxima lectura.
            return true;
        }
        current = status.parent;
    }
    return false;
}

// Con «cd web && npm run dev &» queda un shell esperando a npm: interesa npm.
function describe(data: Data, childrenOf: (pid: number) => Data[], project: string): string {
    const [program = "", ...rest] = data.args;
    const shellCommand = rest[0] === "-c" && SHELLS.test(program) ? rest[1] : undefined;
    if (shellCommand !== undefined) {
        const [child, ...others] = childrenOf(data.pid);
        return child && others.length === 0 ? describe(child, childrenOf, project) : shellCommand.trim();
    }
    // Un programa puede cambiar su línea por un título, como «npm run dev».
    const visible = [nameIt(program), ...rest];
    // En Windows no puede, y npm se ve como «node …\npm-cli.js run dev».
    const [, npm] = visible[0] === "node" ? (/[\\/](npm|npx)-cli\.js$/.exec(rest[0] ?? "") ?? []) : [];
    return (npm ? [npm, ...rest.slice(1)] : visible)
        .join(" ")
        .replaceAll(`${project}/`, "")
        .replaceAll(`${project}\\`, "")
        .trim();
}

function nameIt(program: string) {
    if (/^[a-z]:[\\/]|\.exe$/i.test(program)) {
        return win32.basename(program).replace(/\.exe$/i, "");
    }
    return program.startsWith("/") ? basename(program) : program;
}
