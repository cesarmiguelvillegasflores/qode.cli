import type { BrowserItem } from "../../../shared/browser.ts";
import { escapeLine, escapeText } from "../../../shared/text.ts";
import { waitFor } from "../dialogs.ts";
import type { Server } from "../inventory.ts";
import { addServer } from "../servers.ts";
import { FEATURED_SERVERS } from "./catalog.ts";
import type { Access, Offer } from "./offer.ts";
import { searchRegistry } from "./registry.ts";
import type { Rows, Shelf, StoreRow } from "./shelf.ts";
import { storeTexts } from "./texts.ts";

// The MCP servers to get: the featured ones and, when asked, the registry.

const ORDER: Access[] = ["account", "key", "open", "remote", "local"];

const described = (offer: Offer) =>
    offer.featured
        ? (storeTexts().descriptions as Record<string, string>)[offer.id] ?? ""
        : offer.description;

export const isAdded = (offer: Offer, servers: readonly Pick<Server, "target">[]) =>
    servers.some((server) => server.target === offer.target);

export function offerDetails(offer: Offer) {
    const t = storeTexts();
    const code = (value: string) => `\`${escapeLine(value).replaceAll("`", "'")}\``;
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    const variables = [...(offer.fill ?? []), ...(offer.headers ?? []), ...(offer.args ?? []), ...(offer.env ?? [])]
        .map(({ name, required, description }) =>
            `- ${code(name)}${required ? "" : ` (${t.optional})`}${description ? ` · ${escapeLine(description)}` : ""}`,
        )
        .join("\n");
    return [
        `# ${escapeLine(offer.title)}`,
        escapeText(described(offer)),
        [
            line(t.accessLabel, t.access[offer.access]),
            line(offer.access === "local" ? t.runs : t.address, code(offer.target)),
            ...(offer.page ? [line(t.page, escapeLine(offer.page))] : []),
        ].join("\n"),
        variables ? `## ${t.variables}\n\n${variables}` : "",
        offer.featured ? t.enter : t.unreviewed,
    ]
        .filter(Boolean)
        .join("\n\n");
}

function row(offer: Offer, id: string, group: string, servers: readonly Server[], detail?: string): StoreRow {
    const item: BrowserItem = { id, group, title: escapeLine(offer.title), ...(detail && { detail }) };
    return {
        ...item,
        markdown: () => offerDetails(offer),
        get: (ctx) =>
            addServer(ctx, {
                target: offer.target,
                name: offer.id,
                env: offer.env,
                args: offer.args,
                headers: offer.headers,
                fill: offer.fill,
                // Choosing one of the featured ones is all it takes.
                trusted: offer.featured,
                page: offer.featured ? offer.page : undefined,
                servers,
            }),
    };
}

const featured: Rows = ({ servers }) =>
    FEATURED_SERVERS.filter((offer) => !isAdded(offer, servers))
        .sort((a, b) => ORDER.indexOf(a.access) - ORDER.indexOf(b.access))
        .map((offer) => row(offer, `offer:${offer.id}`, storeTexts().groups[offer.access], servers));

export const serverShelf: Shelf = {
    featured,
    search: {
        title: (again) => (again ? storeTexts().searchAgain : storeTexts().searchOnline),
        help: () => storeTexts().searchHelp,
        async run(ctx) {
            const t = storeTexts();
            const query = (await ctx.ui.input(t.searchQuestion, "postgres"))?.trim();
            if (!query) {
                return undefined;
            }
            const offers = await waitFor(ctx, t.searching(escapeLine(query)), (signal) => searchRegistry(query, signal));
            if (offers.length === 0) {
                ctx.ui.notify(t.none(escapeLine(query)), "info");
                return undefined;
            }
            // In the order the registry gave them.
            return ({ servers }) =>
                offers.map((offer, i) =>
                    row(
                        offer,
                        `found:${i}`,
                        storeTexts().results(escapeLine(query)),
                        servers,
                        isAdded(offer, servers) ? storeTexts().added : undefined,
                    ),
                );
        },
    },
};
