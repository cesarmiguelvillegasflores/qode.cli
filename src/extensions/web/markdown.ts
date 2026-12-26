// An HTML page as Markdown, so that the model reads its text and not its markup. It goes through
// the page once: a damaged or hostile one must not make it hang.

const SKIP = new Set(["script", "style", "noscript", "svg", "template", "iframe", "head", "title"]);
// Around the content, not part of it.
const AROUND = new Set(["nav", "footer", "aside"]);
const BLOCK = new Set([
    "address", "article", "blockquote", "body", "dd", "details", "div", "dl", "dt", "figure",
    "form", "header", "main", "ol", "p", "section", "summary", "table", "tr", "ul",
]);
// Less than this inside <main> is not the content of the page.
const ENOUGH = 200;

const NAMED: Record<string, string> = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–",
    hellip: "…", copy: "©", reg: "®", trade: "™", laquo: "«", raquo: "»", larr: "←", rarr: "→",
};

export function decodeEntities(text: string) {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
        if (name[0] !== "#") {
            return NAMED[name.toLowerCase()] ?? entity;
        }
        const code = name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    });
}

// Where the tag that opens at `from` ends, without taking a ">" inside quotes for it.
function endOfTag(html: string, from: number) {
    let quote = "";
    for (let i = from + 1; i < html.length; i++) {
        const char = html[i]!;
        if (quote) {
            quote = char === quote ? "" : quote;
        } else if (char === '"' || char === "'") {
            quote = char;
        } else if (char === ">") {
            return i;
        }
    }
    return -1;
}

function attribute(attributes: string, name: string) {
    const found = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attributes);
    return found ? decodeEntities(found[1] ?? found[2] ?? found[3] ?? "") : undefined;
}

function linkTo(href: string | undefined, base: string) {
    if (!href || href.startsWith("#")) {
        return undefined;
    }
    try {
        const url = new URL(href, base);
        return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
    } catch {
        return undefined;
    }
}

// Blank lines and spaces left by the tags, but not those of the code blocks.
function tidy(parts: string[], code: string[]) {
    return parts
        .join("")
        // Only from where a run of spaces starts: from each of them it would take too long.
        .replace(/(?<![ \t])[ \t]+\n/g, "\n")
        .replace(/\n[ \t]+(?![-|])/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/\u0000(\d+)\u0000/g, (_mark, index: string) => code[Number(index)] ?? "")
        .trim();
}

export function toMarkdown(source: string, base: string) {
    // The NUL marks where each code block goes.
    const html = source.replaceAll("\u0000", "");
    const title = /<title\b[^<>]*>([^<]*)/i.exec(html)?.[1];
    const all: string[] = [];
    const main: string[] = [];
    const code: string[] = [];
    const links: { all: number; main: number; url: string }[] = [];
    let inMain = 0;
    let around = 0;
    let pre: string[] | undefined;

    const write = (text: string) => {
        if (pre) {
            pre.push(text);
        } else if (around === 0) {
            all.push(text);
            if (inMain > 0) {
                main.push(text);
            }
        }
    };
    const closeLink = () => {
        const link = links.pop();
        if (!link) {
            return;
        }
        for (const [parts, from] of [[all, link.all], [main, link.main]] as const) {
            const text = parts.slice(from).join("").replace(/\s+/g, " ").trim();
            if (text) {
                parts.splice(from, parts.length, `[${text}](${link.url})`);
            }
        }
    };

    let at = 0;
    while (at < html.length) {
        const open = html.indexOf("<", at);
        const text = html.slice(at, open < 0 ? html.length : open);
        if (text) {
            write(decodeEntities(pre ? text : text.replace(/\s+/g, " ")));
        }
        if (open < 0) {
            break;
        }
        if (html.startsWith("<!--", open)) {
            const end = html.indexOf("-->", open + 4);
            at = end < 0 ? html.length : end + 3;
            continue;
        }
        const tag = /^<(\/?)([a-zA-Z][\w:-]*)/.exec(html.slice(open, open + 40));
        const end = tag || html[open + 1] === "!" || html[open + 1] === "?" ? endOfTag(html, open) : -1;
        if (tag && end < 0) {
            // A tag the page never ends: what is left is inside it, and looking for the end of
            // each one that follows would take too long.
            break;
        }
        if (end < 0) {
            // A "<" that opens no tag is text.
            write("<");
            at = open + 1;
            continue;
        }
        at = end + 1;
        if (!tag) {
            continue;
        }
        const closing = tag[1] === "/";
        const name = tag[2]!.toLowerCase();
        const attributes = html.slice(open + tag[0].length, end);

        if (SKIP.has(name)) {
            if (!closing && !attributes.endsWith("/")) {
                const close = new RegExp(`</${name}\\s*>`, "gi");
                close.lastIndex = at;
                // Unclosed, the rest of the page is its content.
                at = close.exec(html) ? close.lastIndex : html.length;
            }
        } else if (AROUND.has(name)) {
            around = Math.max(0, around + (closing ? -1 : 1));
        } else if (name === "pre") {
            if (!closing && !pre) {
                pre = [];
            } else if (closing && pre) {
                const block = pre.join("").replace(/^\n+|\s+$/g, "");
                pre = undefined;
                write(`\n\n\u0000${code.push(`\`\`\`\n${block}\n\`\`\``) - 1}\u0000\n\n`);
            }
        } else if (name === "br") {
            write("\n");
        } else if (pre) {
            continue;
        } else if (name === "main") {
            inMain = Math.max(0, inMain + (closing ? -1 : 1));
            write("\n\n");
        } else if (/^h[1-6]$/.test(name)) {
            write(closing ? "\n\n" : `\n\n${"#".repeat(Number(name[1]))} `);
        } else if (name === "li") {
            write(closing ? "" : "\n- ");
        } else if (name === "td" || name === "th") {
            write(closing ? " | " : "");
        } else if (name === "code") {
            write("`");
        } else if (name === "a") {
            closeLink();
            const url = closing ? undefined : linkTo(attribute(attributes, "href"), base);
            if (url) {
                links.push({ all: all.length, main: main.length, url });
            }
        } else if (BLOCK.has(name)) {
            write("\n\n");
        }
    }
    if (pre) {
        write(pre.splice(0).join(""));
    }

    const inside = tidy(main, code);
    return {
        title: title === undefined ? undefined : decodeEntities(title).replace(/\s+/g, " ").trim(),
        text: inside.length >= ENOUGH ? inside : tidy(all, code),
    };
}
