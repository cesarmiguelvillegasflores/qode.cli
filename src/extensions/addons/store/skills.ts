import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BrowserItem } from "../../../shared/browser.ts";
import { escapeLine, escapeText } from "../../../shared/text.ts";
import { waitFor } from "../dialogs.ts";
import type { Skill } from "../inventory.ts";
import { browse } from "../screen.ts";
import { texts } from "../texts.ts";
import type { Rows, Shelf, StoreRow } from "./shelf.ts";
import { SkillError, downloadSkill, installSkill } from "./skillFiles.ts";
import type { DownloadedSkill, SkillFile } from "./skillFiles.ts";
import { createPreviews } from "./skillPreview.ts";
import type { Preview } from "./skillPreview.ts";
import { FEATURED_SKILLS, repoUrl, searchSkills } from "./skillSearch.ts";
import type { FoundSkill } from "./skillSearch.ts";
import { storeTexts } from "./texts.ts";

// The skills to get: choose one, look at all it brings, and install it.

type Part = BrowserItem & { file?: SkillFile | undefined; project?: boolean | undefined };

// The most of a file that is shown.
const SHOWN = 20_000;

const cut = (written: string) => (written.length > SHOWN ? `${written.slice(0, SHOWN)}\n…` : written);

// Its SKILL.md under what is known of it; if it cannot be had, nothing.
function previewed(preview: Preview | undefined) {
    const t = storeTexts();
    if (!preview || preview === "failed") {
        return [];
    }
    return preview === "waiting"
        ? ["---", t.skills.previewing]
        : ["---", t.skills.preview, escapeText(preview.description), cut(escapeText(preview.body))];
}

function foundDetails(found: FoundSkill, preview?: Preview) {
    const t = storeTexts();
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    return [
        `# ${escapeLine(found.skill)}`,
        found.featured ? (t.skills.descriptions as Record<string, string>)[found.skill] ?? "" : "",
        [
            line(t.skills.repository, `<https://github.com/${escapeLine(found.repo)}>`),
            ...(found.installs ? [line(t.skills.installs, String(found.installs))] : []),
        ].join("\n"),
        found.featured ? "" : t.skills.unreviewed,
        t.skills.enter,
        ...previewed(preview),
    ]
        .filter(Boolean)
        .join("\n\n");
}

function fileContent(skill: DownloadedSkill, file: SkillFile) {
    const t = storeTexts();
    const content = readFileSync(join(skill.folder, file.path));
    if (content.includes(0)) {
        return t.skills.binary(Math.ceil(file.size / 1024));
    }
    const written = cut(escapeText(content.toString("utf8")));
    // Markdown as it is read; the rest, as code that cannot close its own fence.
    return /\.md$/i.test(file.path) ? written : `~~~~~~~~\n${written.replaceAll("~~~~~~~~", "~~~")}\n~~~~~~~~`;
}

function summary(skill: DownloadedSkill, found: FoundSkill) {
    const t = storeTexts();
    const line = (label: string, value: string) => `- **${label}:** ${value}`;
    const size = skill.files.reduce((total, file) => total + file.size, 0);
    return [
        `# ${escapeLine(skill.name)}`,
        escapeText(skill.description),
        [
            line(t.skills.repository, `<https://github.com/${escapeLine(found.repo)}>`),
            line(t.skills.files, `${skill.files.length} · ${Math.ceil(size / 1024)} KB`),
            line(t.skills.license, skill.license ? escapeLine(skill.license).slice(0, 200) : t.skills.noLicense),
        ].join("\n"),
        t.skills.warning,
    ].join("\n\n");
}

// Everything the skill brings, before installing it. Returns whether to install it in the
// project, or undefined not to.
async function review(ctx: ExtensionContext, skill: DownloadedSkill, found: FoundSkill) {
    const t = storeTexts();
    const group = escapeLine(skill.name);
    const parts: Part[] = [
        { id: "install", group, title: t.skills.install, project: false },
        { id: "install-project", group, title: t.skills.installProject, project: true },
        ...skill.files.map((file) => ({ id: `file:${file.path}`, group: t.skills.files, title: escapeLine(file.path), file })),
    ];
    let picked: string | undefined;
    for (;;) {
        const chosen = await browse<Part>(ctx, {
            title: t.skills.review,
            items: parts,
            markdown: (part) => (part.file ? fileContent(skill, part.file) : summary(skill, found)),
            texts: { ...texts(), list: t.skills.reviewList },
            picked,
        });
        if (!chosen || !("item" in chosen)) {
            return undefined;
        }
        // Enter on a file does nothing: it is read on the right.
        if (!chosen.item.file) {
            return chosen.item.project;
        }
        picked = chosen.item.id;
    }
}

const reason = (error: unknown) =>
    error instanceof SkillError
        ? storeTexts().skills.problems[error.problem]
        : escapeLine(error instanceof Error ? error.message : String(error));

async function install(ctx: ExtensionContext, found: FoundSkill): Promise<string | undefined> {
    try {
        const skill = await waitFor(ctx, storeTexts().skills.downloading(escapeLine(found.skill)), (signal) =>
            downloadSkill(repoUrl(found.repo), found.skill, signal),
        );
        try {
            const project = await review(ctx, skill, found);
            if (project === undefined) {
                return undefined;
            }
            installSkill(skill, project ? join(ctx.cwd, CONFIG_DIR_NAME, "skills") : join(getAgentDir(), "skills"));
            return project && !ctx.isProjectTrusted()
                ? texts().done.untrusted
                : texts().done.installed(escapeLine(skill.name));
        } finally {
            skill.discard();
        }
    } catch (error) {
        throw new Error(reason(error));
    }
}

type Previews = ReturnType<typeof createPreviews>;

function row(found: FoundSkill, id: string, group: string, installed?: readonly Skill[], previews?: Previews): StoreRow {
    const added = installed?.some(({ name }) => name === found.skill);
    return {
        id,
        group,
        title: escapeLine(found.skill),
        ...(added && { detail: storeTexts().added }),
        markdown: () => foundDetails(found, previews?.get(found)),
        missing: () => previews?.load(found),
        get: (ctx) => install(ctx, found),
    };
}

const featured: Rows = ({ skills }) =>
    FEATURED_SKILLS.filter((found) => !skills.some(({ name }) => name === found.skill)).map((found) =>
        row(found, `offer:${found.skill}`, storeTexts().skills.group),
    );

export const skillShelf: Shelf = {
    featured,
    search: {
        title: (again) => (again ? storeTexts().searchAgain : storeTexts().skills.search),
        help: () => storeTexts().skills.searchHelp,
        async run(ctx) {
            const t = storeTexts();
            const query = (await ctx.ui.input(t.skills.question, "postgres"))?.trim();
            if (!query) {
                return undefined;
            }
            const found = await waitFor(ctx, t.searching(escapeLine(query)), (signal) => searchSkills(query, signal));
            if (found.length === 0) {
                ctx.ui.notify(t.none(escapeLine(query)), "info");
                return undefined;
            }
            const previews = createPreviews();
            return ({ skills }) =>
                found.map((each, i) => row(each, `found:${i}`, storeTexts().results(escapeLine(query)), skills, previews));
        },
    },
};
