// Which commands a permission covers. A rule is a whole command, valid only as is, or a prefix
// ("npm test *"), valid with more arguments.

import { readOnlySegment } from "../../shared/readOnly.ts";
import { separate } from "../../shared/segments.ts";

interface Program {
    // The subcommands whose prefix can be allowed. "run" also carries the script's name.
    subcommands: readonly string[];
    // The arguments with which the prefix is not valid: they run another program or change
    // where what runs comes from.
    forbidden: RegExp;
}

// Before "--", any npm option can change the shell or the project.
const NODE: Program = { subcommands: ["test", "run"], forbidden: /^-/ };

const PROGRAMS = new Map<string, Program>([
    // Without those that read (already free) or those that run commands, like rebase.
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

// The words of a segment's prefix, if it can be allowed by prefix.
function prefixOf([name, subcommand, script]: readonly string[]): string[] | undefined {
    if (!PROGRAMS.get(name ?? "")?.subcommands.includes(subcommand ?? "")) {
        return undefined;
    }
    if (subcommand !== "run") {
        return [name!, subcommand!];
    }
    return script !== undefined && WORD.test(script) ? [name!, subcommand, script] : undefined;
}

// The words of a rule that is a prefix; undefined if it is an exact command.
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
 * The rules with which a command would be remembered: the prefixes of its segments that are not
 * read only or, if any admits no prefix, the exact command.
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

// Whether the rules allow the command: each segment must match a prefix or be read only.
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

// To forbid, more is looked at: it is enough for a segment to start with the rule, even if the
// command has syntax that separate() does not understand.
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
