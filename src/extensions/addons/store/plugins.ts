import { escapeLine, escapeText } from "../../../shared/text.ts";
import { waitFor } from "../dialogs.ts";
import { installSource } from "../install.ts";
import type { Package } from "../inventory.ts";
import { searchPackages } from "./packageSearch.ts";
import type { FoundPackage } from "./packageSearch.ts";
import type { Rows, Shelf, StoreRow } from "./shelf.ts";
import { storeTexts } from "./texts.ts";

// The plugins to get: pi's packages in npm.

// Asked for once while qode.cli is open.
let popular: FoundPackage[] | undefined;

export const isInstalled = (name: string, packages: readonly Pick<Package, "source">[]) =>
    packages.some(({ source }) => source === `npm:${name}` || source.startsWith(`npm:${name}@`));

function packageDetails(found: FoundPackage) {
    const t = storeTexts();
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    return [
        `# ${escapeLine(found.name)}`,
        escapeText(found.description),
        [
            line(t.plugins.publisher, escapeLine(found.publisher)),
            line(t.plugins.version, escapeLine(found.version)),
            line(t.plugins.downloads, String(found.downloads)),
            line(t.page, `<https://www.npmjs.com/package/${found.name}>`),
        ].join("\n"),
        // Some bring their own MCP, which takes the place of the one the MCP screen manages.
        /mcp/i.test(found.name) ? t.plugins.replacesMcp : "",
        t.plugins.warning,
    ]
        .filter(Boolean)
        .join("\n\n");
}

function row(found: FoundPackage, id: string, group: string, added: boolean): StoreRow {
    return {
        id,
        group,
        title: escapeLine(found.name),
        ...(added && { detail: storeTexts().added }),
        markdown: () => packageDetails(found),
        get: (ctx) => installSource(ctx, `npm:${found.name}`, false),
    };
}

const mostDownloaded =
    (found: FoundPackage[]): Rows =>
    ({ packages }) =>
        found
            .filter(({ name }) => !isInstalled(name, packages))
            .map((each) => row(each, `offer:${each.name}`, storeTexts().plugins.group, false));

export const pluginShelf: Shelf = {
    // Those of the list, if they have already arrived.
    featured: (inventory) => (popular ? mostDownloaded(popular)(inventory) : []),
    async popular() {
        if (popular) {
            return undefined;
        }
        try {
            popular = await searchPackages("", AbortSignal.timeout(20_000));
            return mostDownloaded(popular);
        } catch {
            // Without internet the screen still shows what the user has.
            return undefined;
        }
    },
    search: {
        title: (again) => (again ? storeTexts().searchAgain : storeTexts().plugins.search),
        help: () => storeTexts().plugins.searchHelp,
        async run(ctx) {
            const t = storeTexts();
            const query = (await ctx.ui.input(t.plugins.question, "git"))?.trim();
            if (!query) {
                return undefined;
            }
            const found = await waitFor(ctx, t.searching(escapeLine(query)), (signal) => searchPackages(query, signal));
            if (found.length === 0) {
                ctx.ui.notify(t.none(escapeLine(query)), "info");
                return undefined;
            }
            return ({ packages }) =>
                found.map((each, i) =>
                    row(each, `found:${i}`, storeTexts().results(escapeLine(query)), isInstalled(each.name, packages)),
                );
        },
    },
};
