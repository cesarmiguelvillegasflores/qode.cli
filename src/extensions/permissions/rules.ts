// Qué comandos cubre un permiso. Una regla es un comando completo, que solo
// vale tal cual, o un prefijo («npm test *»), que vale con más argumentos.

import { separate } from "./segments.ts";
import { readOnlySegment } from "./readOnly.ts";

interface Program {
    // Las subórdenes de las que se puede permitir un prefijo. «run» lleva además
    // el nombre del guion.
    subcommands: readonly string[];
    // Los argumentos con los que el prefijo no vale: ejecutan otro programa o
    // cambian de dónde sale lo que se ejecuta.
    forbidden: RegExp;
}

// Antes de «--», cualquier opción de npm puede cambiar el shell o el proyecto.
const NODE: Program = { subcommands: ["test", "run"], forbidden: /^-/ };

const PROGRAMS = new Map<string, Program>([
    // Sin las que leen (ya son libres) ni las que ejecutan comandos, como rebase.
    [
        "git",
        {
            subcommands: ["add", "commit", "switch", "merge", "push", "pull", "fetch"],
            forbidden: /^--(up|rece|exe|out)/,
        },
    ],
    ["npm", NODE],
    ["pnpm", NODE],
    ["yarn", NODE],
    ["bun", NODE],
    [
        "cargo",
        {
            subcommands: ["test", "build", "check", "clippy", "fmt"],
            forbidden: /^(--(config|manifest-path|target-dir)|-Z|-C)/,
        },
    ],
    ["go", { subcommands: ["test", "build", "vet"], forbidden: /^--?(exec|toolexec|modfile|overlay|o|C)(=|$)/ }],
]);

const WORD = /^[\w@][\w:.@/-]*$/;
const WILDCARD = " *";

// Las palabras del prefijo de una orden, si se puede permitir por prefijo.
function prefixOf([name, subcommand, script]: readonly string[]): string[] | undefined {
    if (!PROGRAMS.get(name ?? "")?.subcommands.includes(subcommand ?? "")) {
        return undefined;
    }
    if (subcommand !== "run") {
        return [name!, subcommand!];
    }
    return script !== undefined && WORD.test(script) ? [name!, subcommand, script] : undefined;
}

// Las palabras de una regla que es un prefijo; undefined si es un comando exacto.
function asPrefix(rule: string): string[] | undefined {
    if (!rule.endsWith(WILDCARD)) {
        return undefined;
    }
    const words = rule.slice(0, -WILDCARD.length).split(" ");
    return prefixOf(words)?.length === words.length ? words : undefined;
}

const startsWithPrefix = (segment: readonly string[], prefix: readonly string[]) =>
    prefix.every((word, i) => segment[i] === word);

function covers(prefix: readonly string[], segment: readonly string[]) {
    if (!startsWithPrefix(segment, prefix)) {
        return false;
    }
    const rest = segment.slice(prefix.length);
    const end = rest.indexOf("--");
    const { forbidden } = PROGRAMS.get(prefix[0]!)!;
    return !(end === -1 ? rest : rest.slice(0, end)).some((arg) => forbidden.test(arg));
}

/**
 * Las reglas con las que se recordaría un comando: los prefijos de sus órdenes
 * que no son de solo lectura o, si alguna no admite prefijo, el comando exacto.
 */
export function rulesFor(command: string): string[] {
    const exact = command.trim();
    const segmentList = separate(exact)?.filter((segment) => !readOnlySegment(segment));
    const prefixes = segmentList?.map((segment) => {
        const prefix = prefixOf(segment);
        return prefix && covers(prefix, segment) ? prefix.join(" ") + WILDCARD : undefined;
    });
    return prefixes?.length && prefixes.every((rule) => rule !== undefined)
        ? [...new Set(prefixes)]
        : [exact];
}

// Si las reglas permiten el comando: cada orden debe cumplir un prefijo o ser de
// solo lectura.
export function meets(command: string, rules: readonly string[]) {
    const exact = command.trim();
    if (rules.includes(exact)) {
        return true;
    }
    const prefixes = rules.map(asPrefix).filter((prefix) => prefix !== undefined);
    return (
        separate(exact)?.every(
            (segment) => readOnlySegment(segment) || prefixes.some((prefix) => covers(prefix, segment)),
        ) ?? false
    );
}

// Para prohibir se mira de más: basta con que una orden empiece por la regla,
// aunque el comando tenga sintaxis que separar() no entiende.
export function forbids(command: string, rules: readonly string[]) {
    const words = (text: string) => text.replace(/["'\\]/g, "").split(/\s+/).filter(Boolean);
    const segmentList = command.split(/[;&|\n()`]+/).map(words);
    return rules.some((rule) => {
        if (rule === command.trim()) {
            return true;
        }
        const wildcard = rule.endsWith(WILDCARD);
        const searched = words(wildcard ? rule.slice(0, -WILDCARD.length) : rule);
        return (
            searched.length > 0 &&
            segmentList.some(
                (segment) => startsWithPrefix(segment, searched) && (wildcard || segment.length === searched.length),
            )
        );
    });
}
