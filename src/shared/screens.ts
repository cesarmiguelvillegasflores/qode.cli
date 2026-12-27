// What extensions ask each other to open, through pi's event bus (`pi.events`).

// The documentation (the `handbook` extension): at a page, such as "learn/skills", and at one of
// its `##` sections, from 1.
export const DOCS_EVENT = "qode:show-docs";
export interface DocsNotice {
    page?: string;
    section?: number;
}

// The skills, MCP servers and extensions (the `addons` extension).
export const ADDONS_EVENT = "qode:show-addons";
export type AddonsSection = "skills" | "mcp" | "extensions";
export interface AddonsNotice {
    section?: AddonsSection;
}
