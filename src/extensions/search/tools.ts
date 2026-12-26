// Pi tools that only read. Pi ships them disabled and the model searches with bash, which in
// qode asks permission.
export const SEARCH = ["grep", "find", "ls"];

// It goes to the model, so it is not translated. Needed because pi describes bash as the tool
// for "ls, grep, find, etc.".
export const RULE =
    "Use the grep, find and ls tools to search and list files instead of running those commands " +
    "with bash: they need no permission from the user, and bash does";

// Those that must be activated, according to the active ones and pi's `defaultTools` setting.
export function toActivate(activeOnes: readonly string[], setting: unknown): string[] {
    // Without read, the user has removed pi's tools (--no-tools, --no-builtin-tools) or chosen
    // others.
    if (!activeOnes.includes("read")) {
        return [];
    }
    const entries = Array.isArray(setting) ? setting.filter((e) => typeof e === "string") : [];
    // A name without + or - replaces the selection: it is the complete list they want.
    if (entries.some((e) => !/^[+-]/.test(e))) {
        return [];
    }
    return SEARCH.filter(
        (name) =>
            !activeOnes.includes(name) &&
            // As in pi, the last time it is named counts.
            entries.findLast((e) => e.slice(1) === name) !== `-${name}`,
    );
}

export function hasSearch(activeOnes: readonly string[]) {
    return [...SEARCH, "bash"].every((name) => activeOnes.includes(name));
}
