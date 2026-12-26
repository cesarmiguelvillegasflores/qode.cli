import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BrowserItem } from "../../../shared/browser.ts";
import { escapeLine, escapeText } from "../../../shared/text.ts";
import { waitFor } from "../dialogs.ts";
import type { Server } from "../inventory.ts";
import { browse } from "../screen.ts";
import { addServer } from "../servers.ts";
import { texts } from "../texts.ts";
import { FEATURED_SERVERS } from "./catalog.ts";
import type { Access, Offer } from "./offer.ts";
import { searchRegistry } from "./registry.ts";
import { storeTexts } from "./texts.ts";

// The store of MCP servers: the featured ones and, when asked, the registry.

type Item = BrowserItem & ({ offer: Offer } | { offer?: undefined });

const ORDER: Access[] = ["account", "key", "open", "remote", "local"];

const described = (offer: Offer) =>
    offer.featured
        ? (storeTexts().descriptions as Record<string, string>)[offer.id] ?? ""
        : offer.description;

export const isAdded = (offer: Offer, servers: readonly Pick<Server, "target">[]) =>
    servers.some((server) => server.target === offer.target);

function items(offers: readonly Offer[], servers: readonly Server[], query: string | undefined): Item[] {
    const t = storeTexts();
    const rows = offers
        .map((offer, i) => ({
            id: `offer:${i}`,
            // What was searched goes in one group, in the order the registry gave it.
            group: query === undefined ? t.groups[offer.access] : t.results(escapeLine(query)),
            title: escapeLine(offer.title),
            ...(isAdded(offer, servers) && { detail: t.added }),
            offer,
        }))
        .sort((a, b) => (query === undefined ? ORDER.indexOf(a.offer.access) - ORDER.indexOf(b.offer.access) : 0));
    const search = { id: "search", group: t.groups.search, title: query === undefined ? t.searchOnline : t.searchAgain };
    return [...rows, search];
}

export function offerDetails(offer: Offer) {
    const t = storeTexts();
    const code = (value: string) => `\`${escapeLine(value).replaceAll("`", "'")}\``;
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    const variables = (offer.env ?? [])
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
        offer.featured ? "" : t.unreviewed,
        t.enter,
    ]
        .filter(Boolean)
        .join("\n\n");
}

async function search(ctx: ExtensionContext) {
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
    return { query, offers };
}

// Returns what to say after adding one, or undefined if it was closed.
export async function serverStore(ctx: ExtensionContext, servers: readonly Server[]): Promise<string | undefined> {
    let found: { query: string; offers: Offer[] } | undefined;
    let picked: string | undefined;
    for (;;) {
        const t = storeTexts();
        const chosen = await browse<Item>(ctx, {
            title: t.servers,
            items: items(found?.offers ?? FEATURED_SERVERS, servers, found?.query),
            markdown: (item) => (item.offer ? offerDetails(item.offer) : `# ${item.title.slice(2)}\n\n${t.searchHelp}`),
            texts: { ...texts(), list: t.list },
            picked,
        });
        if (!chosen) {
            if (!found) {
                return undefined;
            }
            // Esc on the results goes back to the featured ones.
            found = undefined;
            picked = "search";
            continue;
        }
        picked = chosen.id;
        try {
            if (chosen.offer) {
                const { id, target, access, env = [] } = chosen.offer;
                const said = await addServer(ctx, { target, name: id, key: access === "key", env });
                if (said !== undefined) {
                    return said;
                }
            } else {
                const next = await search(ctx);
                if (next) {
                    found = next;
                    picked = undefined;
                }
            }
        } catch (error) {
            ctx.ui.notify(texts().failed(escapeLine(error instanceof Error ? error.message : String(error))), "error");
        }
    }
}
