// Recognizes the commands that only read, for plan mode and for the workflow. Unlike dangerous.ts, it is a closed
// list: what is not fully understood does not pass.

import { separate } from "./segments.ts";

type Check = (args: readonly string[]) => boolean;

const anyone: Check = () => true;
const without =
    (...forbiddenOnes: RegExp[]): Check =>
    (args) =>
        !args.some((arg) => forbiddenOnes.some((pattern) => pattern.test(arg)));
const optionsOnly: Check = (args) => args.every((arg) => arg.startsWith("-"));
const versionOnly: Check = (args) => args.length === 1 && args[0] === "--version";

// Those that list without arguments, but with a name create it: only the listing options, and a
// name only if one of them asks for it.
function listing(options: RegExp, withName: RegExp): Check {
    return (args) =>
        args.every((arg) => !arg.startsWith("-") || options.test(arg)) &&
        (optionsOnly(args) || args.some((arg) => withName.test(arg)));
}

const startsWithPrefix =
    (...subcommands: string[]): Check =>
    ([firstOne]) =>
        firstOne !== undefined && subcommands.includes(firstOne);

// Git accepts long options abbreviated: "--outp" is "--output".
const withoutTyping = without(/^--(ou|ext|textc|filt)/);

const GIT = new Map<string, Check>([
    ...[
        "status", "diff", "log", "show", "blame", "shortlog", "describe", "rev-parse",
        "rev-list", "ls-files", "ls-tree", "cat-file", "merge-base", "count-objects",
    ].map((name) => [name, withoutTyping] as const),
    [
        "branch",
        listing(
            /^(-a|-r|-v|-vv|-l|--(all|remotes|list|show-current|verbose|merged|no-merged|contains|no-contains|points-at)|--(sort|format|merged|no-merged|contains|points-at)=.*)$/,
            /^(-l|--list|--merged|--no-merged|--contains|--no-contains|--points-at)$/,
        ),
    ],
    [
        "tag",
        listing(
            /^(-l|-n\d*|--list|--contains|--points-at|--(sort|format|contains|points-at)=.*)$/,
            /^(-l|--list|--contains|--points-at)$/,
        ),
    ],
    ["remote", (args) => args.length === 0 || args.join(" ") === "-v" || args[0] === "get-url"],
    ["stash", (args) => startsWithPrefix("list", "show")(args) && withoutTyping(args)],
    ["reflog", (args) => args.length === 0 || (args[0] === "show" && withoutTyping(args))],
    ["worktree", startsWithPrefix("list")],
    ["--version", anyone],
]);

const git: Check = (args) => {
    // The other global options can change the configuration and, with it, which programs it
    // runs.
    const rest = args[0] === "--no-pager" ? args.slice(1) : args;
    return GIT.get(rest[0] ?? "")?.(rest.slice(1)) ?? false;
};

const ORDERS = new Map<string, Check>([
    ...[
        "pwd", "whoami", "uname", "ls", "stat", "du", "df", "wc", "nl", "cut", "tr", "head", "cat",
        "which", "echo", "basename", "dirname", "realpath", "readlink", "true", "cmp",
    ].map((name) => [name, anyone] as const),
    // Between folders it would also read the files with secrets.
    ["diff", without(/^-[^-]*r/, /^--r/)],
    // Never ends.
    ["tail", without(/^-[^-]*[fF]/, /^--(f|r)/)],
    // Builds a database.
    ["file", without(/^-[^-]*C/, /^--c/)],
    ["tree", without(/^-[^-]*[oR]/, /^--o/)],
    ["sort", without(/^-[^-]*[oT]/, /^--(o|co|t)/)],
    // The second file is where it writes.
    ["uniq", optionsOnly],
    ["date", (args) => args.every((arg) => arg === "-u" || arg.startsWith("+"))],
    // For filtering an output. On a folder it would read files with secrets, and there is
    // already the grep tool.
    ["grep", without(/^-[^-]*[rRd]/, /^--(r|de|di)/)],
    ["git", git],
    ["node", versionOnly],
    ["npm", versionOnly],
    ["python", versionOnly],
    ["python3", versionOnly],
]);

// A segment already separated from the rest: its name and its arguments.
export function readOnlySegment([name, ...args]: readonly string[]) {
    return ORDERS.get(name!)?.(args) ?? false;
}

export function isReadOnly(command: string) {
    return separate(command.trim())?.every(readOnlySegment) ?? false;
}
