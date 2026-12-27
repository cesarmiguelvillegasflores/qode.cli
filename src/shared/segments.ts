// Splits a command into its segments. Used by the read-only list and the rules.

// A ">" that only discards the output or joins errors with it.
const DISCARD = /^(?:[12]?>\s?\/dev\/null|2>&1)(?=$|[\s;|&])/;
// Outside quotes they can write, run something else or name files that are not seen in the
// command.
const SPECIAL = /[$`\\(){}<>#*?[\]!\n\r]/;

// The segments joined with |, &&, || or ;, each with its arguments. Returns undefined for any
// other shell syntax.
export function separate(command: string): string[][] | undefined {
    const segmentList: string[][] = [[]];
    let word: string | undefined;
    const terminate = () => {
        if (word !== undefined) {
            segmentList.at(-1)!.push(word);
            word = undefined;
        }
    };
    for (let i = 0; i < command.length; ) {
        const rest = command.slice(i);
        const letter = command[i]!;
        const discarding = word === undefined ? DISCARD.exec(rest) : null;
        const joining = /^(\|\||&&|\||;)/.exec(rest);
        if (discarding) {
            i += discarding[0].length;
        } else if (joining) {
            terminate();
            segmentList.push([]);
            i += joining[0].length;
        } else if (letter === " " || letter === "\t") {
            terminate();
            i++;
        } else if (letter === "'" || letter === '"') {
            const end = command.indexOf(letter, i + 1);
            const inside = command.slice(i + 1, end);
            // Inside double quotes, the shell still interprets these.
            if (end === -1 || (letter === '"' && /[$`\\!]/.test(inside))) {
                return undefined;
            }
            word = (word ?? "") + inside;
            i = end + 1;
        } else if (letter === "&" || SPECIAL.test(letter)) {
            return undefined;
        } else {
            word = (word ?? "") + letter;
            i++;
        }
    }
    terminate();
    return segmentList.every((segment) => segment.length > 0) ? segmentList : undefined;
}
