// A guiding detection: when in doubt it is better to ask too much. It cannot recognize a
// command hidden in a script, a variable or encoded text.

// git with its global options, so as not to confuse "git -C path clean" with "git commit -m
// clean" or with "git status && npm run clean".
const GIT = String.raw`\bgit(?:\s+-\S+(?:\s+[^\s-]\S*)?)*\s+`;

const PATTERNS = [
    /\b(sudo|doas)\b/,
    // Recursive rm, with or without -f: without a terminal, rm does not ask for confirmation
    // either.
    /\brm\b[^]*?(?<![\w-])(-[a-z]*r|--r)/i,
    // Forced git push: --force, --force-with-lease, -f or +branch.
    /\bgit\b[^]*?\bpush\b[^]*?(?<![\w-])(--for|-[a-z]*f|\+\S)/i,
    // git push that deletes remote branches: --mirror, --delete, --prune, -d or :branch. Git
    // accepts long options abbreviated.
    new RegExp(GIT + String.raw`push\b[^]*?\s(--mi|--de|--pru|-[a-z]*d|:\S)`),
    new RegExp(GIT + String.raw`reset\b[^]*?\s--h(a(rd?)?)?(?![\w-])`),
    new RegExp(GIT + String.raw`clean\b`),
    /\bfind\b[^]*?\s-(delete\b|exec(dir)?\b[^]*?\brm\b)/,
    // Downloading and running what was downloaded.
    /\b(curl|wget)\b[^]*?\|\s*(\S*\/)?(env\s+)?((ba|z|da|fi)?sh|python3?|node|perl|ruby)(?![\w.-])/,
    /\b(ba|z|da)?sh\b[^]*?(<\(|\$\()\s*(curl|wget)\b/,
    // Overwriting disks or files beyond recovery.
    /\bdd\b[^]*?\sof=/,
    /\bmkfs\b/,
    /\bshred\b/,
    /\b(chmod|chown|chgrp)\b[^;&|\n]*?(?<![\w-])(-[a-zA-Z]*R|--recursive)/,
    // Discarding uncommitted changes, branches or what is in the stash.
    new RegExp(GIT + String.raw`checkout\b[^;&|\n]*?\s(--(?=\s|$)|\.(?=\s|$|[;&|])|-f(?![\w-])|--force(?![\w-]))`),
    new RegExp(GIT + String.raw`restore\b`),
    new RegExp(GIT + String.raw`switch\b[^;&|\n]*?\s(-f(?![\w-])|--force(?![\w-])|--di)`),
    new RegExp(GIT + String.raw`branch\b[^;&|\n]*?\s-[a-zA-Z]*D`),
    new RegExp(GIT + String.raw`stash\s+(drop|clear)\b`),
    /\bdocker\b[^;&|\n]*?\s(prune|volume\s+(rm|remove))(?![\w-])/,
    /\b(npm|pnpm|yarn|bun)\b[^;&|\n]*?\spublish(?![\w:-])/,
];

export function isDangerous(command: string) {
    const joined = command.replace(/\\\n/g, "");
    // A path with spaces in quotes is a single argument, but bash -c "git clean" is a command:
    // both readings are tried.
    const grouped = joined.replace(/"[^"]*"|'[^']*'|\\\s/g, (text) =>
        text.replace(/\s/g, "_"),
    );
    return [joined, grouped].some((reading) => {
        // Removes quotes and backslashes: "rm", \rm or r''m are rm.
        const normalized = reading.replace(/["'\\]/g, "");
        return PATTERNS.some((pattern) => pattern.test(normalized));
    });
}
