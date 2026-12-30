import { fuzzyFilter } from "@earendil-works/pi-tui";
import { GUIDES } from "../../shared/guides.ts";
import type { GuideId } from "../../shared/guides.ts";
import type { Item } from "../../shared/rows.ts";
import type { AddonsSection } from "../../shared/screens.ts";
import { texts } from "./texts.ts";
import type { EntryId, GroupId, SubmenuId, TopicId } from "./texts.ts";

export interface Topic {
    id: TopicId;
    group: GroupId;
    // What the model must know about pi and qode to give the lesson without making things up.
    // It comes from pi's documentation (node_modules/@earendil-works/pi-coding-agent/docs/) and
    // from CLAUDE.md: review it when updating pi.
    data: string;
    // Listed inside that submenu, not in the first list.
    parent?: SubmenuId;
}

// The topics, in the order they are shown.
export const TOPICS: readonly Topic[] = [
    {
        id: "agent",
        group: "basics",
        data:
            "qode.cli is a coding agent built on pi. An agent is a loop: the user's message goes to " +
            "a model, the model answers with text and tool calls (read files, run bash commands, " +
            "edit or write files), qode.cli runs the tools and sends the results back, turn after " +
            "turn, until the model has nothing left to do. The model can only act through its " +
            "tools. Esc stops the agent while it is working. qode.cli starts in auto mode, where a model " +
            "checks what could do harm before it runs; in manual mode every tool except read, grep, " +
            "find and ls asks the user for permission first.",
    },
    {
        id: "model",
        group: "basics",
        data:
            "The model (an LLM) is the AI that reads the conversation and writes the answers; the " +
            "agent is the program around it. /model or Ctrl+L opens the model selector; " +
            "/scoped-models chooses which models to cycle through. The current " +
            "model and its thinking level are in qode.cli's top bar and, if the terminal is " +
            "wide enough, in the status panel on the right. Models differ in quality, speed, " +
            "price and context window size, and a model is only available once its provider is " +
            "connected (/login).",
    },
    {
        id: "provider",
        group: "basics",
        data:
            "A provider is the company or server that runs the model: Anthropic, OpenAI, Google " +
            "Gemini, OpenRouter, GitHub Copilot, Mistral, Groq… or a local server such as Ollama, " +
            "LM Studio or vLLM. /login [provider] signs in through the browser (to use a " +
            "subscription the user already pays for) or stores an API key; credentials are saved " +
            "in auth.json in pi's agent directory (~/.pi/agent by default), which must never be " +
            "shared or committed. /logout removes them. An environment variable also works, e.g. " +
            "ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY. Local or compatible endpoints are " +
            "added in models.json in the agent directory. After /login, pick a model with /model.",
    },
    {
        id: "context",
        group: "basics",
        data:
            "Models read and write text as tokens, pieces of words (in English roughly four " +
            "characters each). Providers charge per token. The context window is the maximum number " +
            "of tokens a model can take in one request: the system prompt, context files " +
            "(AGENTS.md/CLAUDE.md), tool definitions, skill descriptions and the active " +
            "conversation, including every tool result. The right side of qode.cli's top bar " +
            "shows the context usage, the accumulated cost and the plan's usage when the provider " +
            "reports it; /session shows the tokens. Large tool outputs (big files, long " +
            "logs) fill the context fast. Near the limit pi compacts the conversation automatically; /new starts " +
            "with an empty context.",
    },
    {
        id: "reasoning",
        group: "basics",
        data:
            "The thinking level sets how much the model reasons before answering: off, minimal, " +
            "low, medium, high, and on some models xhigh or max. More thinking helps with hard " +
            "problems but is slower and uses more tokens. /thinking selects the level and " +
            "Shift+Up and Shift+Down raise and lower it among the levels the model supports (they " +
            "replace pi's Shift+Tab); Ctrl+T shows or hides the thinking blocks. qode.cli's top " +
            "bar shows the current level next to the model, in a color that changes with it. Models without reasoning have no levels.",
    },
    {
        id: "tools",
        group: "use",
        data:
            "Tools are the actions the model can request. pi enables read, bash, edit and write by " +
            "default, and qode.cli also enables grep, find and ls, unless the defaultTools setting " +
            "in settings.json removes them (for example [\"-grep\"]) or lists the tools to use; " +
            "extensions and MCP servers can add more. For slow commands and servers the model has bash_background: it " +
            "does not wait, and qode.cli tells it when the command ends, even if it had already finished its turn; " +
            "it asks for the same permission as bash, shows in the PROCESSES panel and ends when qode.cli closes. qode sounds when the agent asks for a permission or a question and when it finishes; /qode:sound turns that off or on. Alt+M or /qode:voice dictates the message: it records, the same key again transcribes it on the computer and writes it in the chat, and Esc cancels; if a program to record or transcribe is missing, qode says how to install it (on Omarchy, omarchy-install-dictation-voxtype; elsewhere Voxtype, openai-whisper or whisper.cpp). Alt+H or /qode:docs opens the documentation full screen, in the user's language: what ODD, skills, MCP servers and extensions are, and how to use each part of qode.cli. Alt+E or /qode:addons opens three screens, switched with Tab: skills (/qode:skills), MCP servers (/qode:mcp) and plugins, which are pi's packages and extensions (/qode:plugins). Each shows the user's own, to turn off or remove (moved aside, not deleted), and below what can be got: Anthropic's skills and a search of skills.sh, where stopping on a result shows its SKILL.md without downloading it, looked at before installing; well-known MCP servers added with Enter, opening the browser if an account is needed, and the official registry; the most downloaded packages of npm and a search. An MCP server added there can be used at once, and each one says how many tools it gives or why none (connecting, not connected, needs /reload), and Enter on it, See its tools, lists them with a search, what each does and its parameters; other changes need /reload. The skill-creator skill comes with qode.cli. The model searches the web with qode_web_search (only the query goes to Exa; EXA_API_KEY raises the free limit) and reads pages with qode_web_fetch, which asks in plan and manual mode and is reviewed in auto; the user's own web_search or web_fetch extensions take their place. The up arrow in the chat recalls earlier messages, also those of the project's other sessions. Ctrl+V in the chat pastes a copied image: it shows as [Image 1], with a thumbnail above the chat (on kitty; elsewhere its size), and is sent with the message, if the model can see images. While a question or permission waits, the keys of the changes (Ctrl+R), addons (Alt+E), agents (Alt+W), processes (Alt+S) and documentation (Alt+H) screens, and lazygit (Alt+G), still open them, and on closing the question is still there. When a decision is the user's, the model can ask with ask_user: options to choose from (several at once when it applies: space marks them), the " +
            "first marked as recommended, and a last row where the user types an answer of their own and " +
            "sends it with Enter; Esc leaves it unanswered and stops it. qode.cli has three modes, shown below the chat; " +
            "Shift+Tab switches between them and /mode [plan|manual|auto] chooses one. Every session " +
            "starts in auto. Manual: read, grep, find and ls run freely; any other tool shows what it will do (the path and diff, the " +
            "command or the input) and asks: Allow once, Allow for this session, Always allow in " +
            "this project (commands and other tools, saved outside the project; /permissions removes " +
            "it), or Block. Read-only commands such as git status run without asking. Esc " +
            "blocks too. write and edit share the session permission, and each command has its own " +
            "(allowing npm test does not allow npm publish), so allowing files never allows " +
            "commands. Writing or editing outside the project folder, " +
            "and commands that look destructive (deleting files, discarding git changes, force " +
            "pushes…), always ask, without the session option; this is a safety net, not a " +
            "sandbox. Auto, the default: it does not ask. Reading, read-only commands and edits inside the " +
            "project run; anything else (other commands, edits outside or of .git, .pi and files with keys, " +
            "MCP and other tools) is read first by a second model, which lets it run or blocks it without " +
            "asking: it blocks destroying what was there, pushing or deploying without being asked, downloading " +
            "and running code, sending data out, changing the agent's own settings and going beyond what was " +
            "asked. It sees the user's messages and the agent's calls, not their results. The model is told why " +
            "it was blocked. What a quick check would block is read a second time with more care. After three blocks in a row, or twenty in a session, or if the check cannot be made, the user is asked. " +
            "The check uses the cheapest recent model of the provider (the Auto mode check role of " +
            "/qode:profiles changes it) and its cost counts in the top bar. Saved and session permissions and " +
            "deny rules still apply. It can be wrong: it is not a sandbox. Without an interface there is no auto " +
            "mode: it works as manual and blocks what would ask. " +
            "Plan: nothing can be changed; the agent reads, runs simple " +
            "read-only commands (git status, git diff…), and presents a plan, which the user approves " +
            "to carry out in auto or manual mode, or writes in the last option what to improve, and the agent revises the plan and presents it again (Esc just stops it). The tasks, in a panel on the " +
            "right, are the steps of the approved plan or of any longer work, which the agent ticks off as it goes. Alt+A gives the keyboard to the Changes panel there, with the last 5 files changed and not yet committed (✦ marks the ones the agent edited in this session): choosing one shows its changes, and E opens it in qode.cli's editor (Ctrl+S saves, Esc closes). The STATS panel, above it, shows the project, model, mode, session and, apart, the first three MCP servers and plugins: Alt+E, or a click on them, opens the screen with all of them and the skills. An MCP server's tools are listed there under its description. Both always stay open. Below them, the PROCESSES panel (PROCESOS in Spanish) appears only while commands of the project keep running in the background, such as a local server; Alt+S, /qode:processes or a click on it opens a panel to pause and resume them (Enter) or end them for good (X twice), and the TASKS panel (TAREAS), only when there are steps. They need a terminal of at least 114x21. Ctrl+R or " +
            "/qode:changes reviews, full screen, every change not yet committed in git: the files of every git worktree on the left, under their branch and folder, with search, and the whole chosen file, with added and removed lines, on the right. Enter goes to the file, where Shift+arrows or the mouse select lines, [ and ] jump between changes and E edits it in the same place (Tab from the list; Ctrl+S saves, Esc closes the editor), Ctrl+E opens it in the user's own editor (/editor chooses which of the installed ones, by default the system's $VISUAL or $EDITOR, and can make it the one E uses too; Ctrl+G in the chat writes the message in it), and Esc goes back. Since a large task starts, its changes stay listed to review, committed or not, until the user marks them: Alt+V marks the chosen file (it goes to the reviewed part, and comes back with only the new lines if it changes) or takes it back, Alt+T marks all. Each branch has its own list, kept inside .git and never pushed; integrating a branch carries what was not seen to the destination. Deleting a worktree with files to review says so first. Without a git repository it offers to create one, with a first commit and the branches main and dev. Alt+G, /lazygit or a click on the branch in the STATS panel opens lazygit, a separate program for commits, branches, push and history, over the whole terminal; closing it (q) returns to qode.cli. It is not included: if it is missing, qode.cli shows the command to install it. In the review, Ctrl+N asks null to explain the file's changes, or the selected lines, in balloons (Enter next, P to ask it something, Esc ends); it uses the current model, apart from the conversation. In manual and plan, reading " +
            "files that may hold keys or passwords (.env, private keys…) always asks. Session " +
            "permissions reset with /new, /resume, /fork and /reload. With -p " +
            "(print mode, no interface) only reading is allowed, plus the saved permissions and what " +
            "--allow lists (--allow \"edit,npm test\"). Ctrl+O expands or collapses tool " +
            "output.",
    },
    {
        id: "sessions",
        group: "use",
        data:
            "A session is a saved conversation (a JSONL file under ~/.pi/agent/sessions/, grouped by " +
            "folder). /new starts an empty session; /resume opens a picker of earlier ones; Alt+R, /qode:sessions or a click on the session in the STATS panel (ESTADO in Spanish) opens this project's sessions, also those of its git worktrees with their branch, deleted ones included, where Enter opens one (moving to its folder, or to the main one if the worktree is gone) and Tab renames it; " +
            "`qode --continue` reopens the latest one in the current folder. A session is a tree: " +
            "/tree lets the user go back to an earlier message and continue from there, creating a " +
            "branch, without losing the other path. /fork copies the history up to an earlier user " +
            "message into a new session; /clone duplicates the session; /name names it; /session " +
            "shows its info and stats; /export saves it as HTML or JSONL. Starting a new session " +
            "for an unrelated task keeps the context small and focused.",
    },
    {
        id: "compaction",
        group: "use",
        data:
            "Compaction summarizes older messages to free context: pi adds a summary and keeps the " +
            "recent messages, and the original entries stay in the session file. It happens " +
            "automatically when the context approaches the model's limit, or manually with " +
            "/compact, which accepts instructions, e.g. `/compact keep the decisions about the " +
            "database`. A summary loses details, so for a new unrelated task /new is often better.",
    },
    {
        id: "commands",
        group: "use",
        data:
            "Slash commands are typed in the chat starting with /. In qode.cli: Ctrl+P opens the " +
            "command menu (type to filter, Enter runs, Tab writes the command to add arguments); " +
            "Ctrl+K or F1, or /hotkeys, opens the keyboard shortcuts panel; Ctrl+H or /help opens " +
            "this help with null; /welcome repeats the welcome, in which null explains the whole " +
            "screen; /theme changes the colors; " +
            "/language switches qode.cli between English and Spanish; /settings opens pi's " +
            "settings. Prompt templates and skills become commands too (/name, /skill:name). " +
            "Starting a message with `!` runs a shell command and sends its output to the model; " +
            "`!!` runs it without sending the output.",
    },
    {
        id: "odd",
        group: "workflow",
        parent: "workflow",
        data:
            "ODD (Organic Driven Development) is qode.cli's workflow on " +
            "every request. Organic: the process grows with the task, so small work stays light and " +
            "large work leaves a record. In order: authorize (files change only when asked; questions, " +
            "reviews and proposals are read-only), explore before deciding, ask the user about each " +
            "decision that changes what they get instead of assuming it (one question per decision, the " +
            "smallest choice first) and build only what was asked or chosen, size the task, track a " +
            "large one in a document, work step by step, verify and close. A task is small when it is one bounded change with a clear outcome (a fix, " +
            "a text, a style, one function): it is just done. It is large when it adds a feature (user " +
            "management, a cart, a search), is a migration or redesign, has several parts that could be " +
            "checked on their own or requirements that could be lost; there is no medium size, and in " +
            "doubt it is large. This is enforced: the model sizes each request with a tool, shown in the " +
            "chat as Small task or Large task with why next to it (Ctrl+O shows a longer explanation and each answer), and its edits and the commands that change something are " +
            "refused until it does, and for a large task until the document is open. It cannot lower a large one by sizing it again. If it sized it " +
            "wrong, the user can say so. In a folder without git, qode offers once to create it, with a first " +
            "commit on main and a dev branch to work on, leaving out secrets and dependencies, with the name " +
            "and email kept in that repository only; and a large task starting on main suggests dev. " +
            "When a task in its own branch is done, qode asks whether to improve something, integrate it into " +
            "dev or another branch (one merge commit, never a push, aborted on conflicts) and then delete " +
            "its worktree and branch; /qode:work offers it later. " +
            "For a large one qode switches to plan mode by itself (unless " +
            "another large task of the conversation is unfinished), presents scope, requirements and " +
            "steps, and once the user approves them opens its task " +
            "document, odd/tasks/<name>.md in the project, before changing files, with the " +
            "approved plan, the user's requirements in their words, the tasks with the evidence of each one done, the risk " +
            "and a log; the TASKS panel follows it, one step at a time: qode refuses completing several " +
            "steps at once or one that was not in progress. When opening it, qode asks whether to create the " +
            "branch feat/<name> in its own worktree (the folder .qode/worktrees/<name> inside the " +
            "project, which git does not see, where the conversation moves) or to work here, and whether " +
            "to commit after each task. A new worktree starts from the last commit: with files not " +
            "committed, qode lists them and asks to commit them first or to leave them out. /qode:work lists the documents of " +
            "every worktree, opens them and continues them, and null says so on opening qode.cli if one " +
            "is unfinished. The branch is only merged and the worktree removed when the user asks: when the " +
            "task is done, from /qode:work, or in the chat (the agent calls a tool and qode itself asks and " +
            "merges). It says which files stop a merge. After merging into a branch open in a folder (dev), the agent checks there that " +
            "everything works; if it fails the user chooses to fix it or undo the merge. For several tasks at once the user opens one qode per terminal; qode warns before committing where " +
            "another one is open and keeps a worktree that has one inside. dev keeps the work being tried and main what can go " +
            "to production: passing dev to main happens only when asked (/qode:work, or the chat), shows the " +
            "commits first, leaves the user's folder on dev and never pushes. " +
            "Documents are written in the user's language, or in English (fewer tokens) with " +
            "/qode:workflow docs en. It writes the test first when there are tests and the behavior is " +
            "clear, reproduces a bug before fixing it, verifies before saying it is done, and ends each " +
            "change saying apart what it did, what it checked and what is pending, with its risk, " +
            "which does not depend on size. Other problems it notices are mentioned, not fixed. " +
            "/qode:workflow turns it off or on. The guides the model follows can be read, in the " +
            "user's language, in /help, The qode workflow, The guides the AI follows (the model gets the " +
            "English ones). The user's own rules, for all projects, go in ~/.pi/agent/qode-rules.md " +
            "(/help, The qode workflow, My rules), in any language: they are sent with every request and " +
            "win over the workflow, but not over permissions or what is enforced. The project's AGENTS.md " +
            "wins over both.",
    },
    {
        id: "subagents",
        group: "workflow",
        parent: "workflow",
        data:
            "The model can send subagents (tool qode_subagent), other sessions that do one task and " +
            "report: explorers that only read, several at once, when understanding takes much reading; " +
            "writers, in a large task with big parts that share no file, which edit only the paths they " +
            "are given and run nothing; a verifier after a high risk change, which runs the checks and " +
            "edits nothing. They cannot see the conversation. They have the session's permissions and " +
            "mode; the writer and the verifier also load the user's extensions. The chat shows what each " +
            "does and spends, Ctrl+O shows their reports and Esc stops them. Each kind has a null of its " +
            "own color that goes from the chat to the SUBAGENTS panel on the right. Alt+W, /qode:agents " +
            "or a click on that panel opens the subagents screen: the agent and its subagents on the " +
            "left, what the chosen one does on the right; a shows all the sessions of the project and o " +
            "opens another one.",
    },
    {
        id: "profiles",
        group: "workflow",
        parent: "workflow",
        data:
            "Subagents use the main agent's model unless /qode:profiles gives their role another one. " +
            "That screen sets the model, how much it thinks and a backup model (used when it fails) of " +
            "the main agent, the explorer, the writer, the verifier, the reviewers and the auto mode " +
            "check, and offers Quality, Balanced and Saving profiles made from the latest models of the " +
            "provider in use, chosen by price. A change holds for the conversation; it can be saved as " +
            "the default or pinned to the project (both in qode.json).",
    },
    {
        id: "review",
        group: "workflow",
        parent: "workflow",
        data:
            "qode.cli has a light form of RDD (review driven development): /qode:review [what], only when " +
            "the user asks, sends four reviewers that only read (risk, reliability, resilience, " +
            "readability) over the uncommitted changes or what is named, and the agent puts what they " +
            "find together and offers to fix it. A high risk large task (said by the model, or because it " +
            "edited permissions, tokens, sessions, data or delivery files) cannot be closed until a verifier has approved it " +
            "since its last change (one that finds problems does not), unless the user chooses to close it without. The details of checking " +
            "are in the qode-verify skill (/skill:qode-verify).",
    },
    {
        id: "pull-requests",
        group: "workflow",
        parent: "workflow",
        data:
            "qode.cli pushes or opens a pull request only when asked. Before that the model reads the " +
            "qode-pull-request skill: it counts the lines written since the base branch (not lock files " +
            "or generated code); up to about 400 it opens one; above it, it asks whether to split them " +
            "into chained pull requests (recommended: one branch per part, each with its tests, each " +
            "pointing to the one before) or to open a single one. The repository's own rules win. It is " +
            "guidance for the model, not a block. Opening them needs a tool such as GitHub's gh, signed " +
            "in; without it the model gives the text to paste.",
    },
    {
        id: "skills",
        group: "extend",
        parent: "about-skills",
        data:
            "A skill is a folder with a SKILL.md file: frontmatter with `name` and `description`, " +
            "then instructions; it can bundle scripts, references and assets. pi lists only each " +
            "skill's name and description in the system prompt and the model reads the full " +
            "SKILL.md when a task matches, so the description must say what it does and when to " +
            "use it. `/skill:name [request]` forces it. User skills go in ~/.pi/agent/skills/ " +
            "(also ~/.agents/skills/), project skills in .pi/skills/ or .agents/skills/. Run " +
            "/reload after adding one. Project skills load only after the project is trusted; " +
            "review unfamiliar skills, since they can tell the model to run scripts.",
    },
    {
        id: "mcp",
        group: "extend",
        parent: "about-mcp",
        data:
            "MCP (Model Context Protocol) is a standard way to connect an agent to external " +
            "programs (servers) that provide tools and resources: databases, browsers, issue " +
            "trackers, documentation… Servers run locally over stdio or remotely over HTTP; a server " +
            "is a specific program that speaks MCP, not any command. Add one from a terminal, " +
            "outside qode.cli (`qode mcp` is the same as `pi mcp`): for example `qode mcp add " +
            "filesystem -- npx -y @modelcontextprotocol/server-filesystem .` adds the official " +
            "file system server (it needs Node.js), and `qode mcp add <name> --url <url>` adds a " +
            "remote one; add `-l` to save it in the project, and check it with `qode mcp list`. " +
            "It is easier inside qode.cli: /qode:mcp lists the user's servers and, below, well-known " +
            "ones (Expo, Sentry, Linear, Notion, Vercel, Supabase, Stripe, Canva, GitHub, Context7, " +
            "DeepWiki, Hugging Face, Playwright, Chrome DevTools, Filesystem). Enter adds one to all " +
            "projects without asking anything else, connects it and opens the browser if it needs the " +
            "account; a server that only takes a key asks to paste it, typed hidden and saved in the " +
            "agent's folder (qode-keys, not encrypted). GitHub uses the session of the gh program, " +
            "signing into it in the browser with a code if needed, or a pasted token. Playwright uses " +
            "Google Chrome or, without it, the user's Chromium, hidden unless /qode:browser shows it " +
            "(on or off; if Playwright is already running, /mcp reconnect playwright applies it). The same screen " +
            "searches the official MCP registry, whose results are not reviewed, adds one by its " +
            "address or command (asking for a token if it has no sign-in, and offering another header or " +
            "a variable if it still does not connect), asks for whatever a listed one needs (token, " +
            "headers, part of its address, arguments), and signs in, signs out, turns off or removes each. " +
            "Configuration lives in " +
            "~/.pi/agent/mcp.json (user) or .pi/mcp.json (project, read only after trusting the " +
            "project), in the usual `mcpServers` format. Inside qode.cli, /mcp shows the " +
            "connections and lets the user sign in, reconnect, or enable and disable servers; run " +
            "/reload after changing the configuration. qode.cli asks permission before each MCP " +
            "tool call.",
    },
    {
        id: "templates",
        group: "extend",
        data:
            "A prompt template is a Markdown file whose name becomes a command: " +
            "~/.pi/agent/prompts/review.md is /review (project templates go in .pi/prompts/). " +
            "Optional frontmatter has `description` and `argument-hint`. The body can use " +
            "arguments: $1, $2…, $@ for all of them, ${1:-default}. Example body: `Review the " +
            "staged changes. Focus on ${1:-correctness}.`, used as `/review security`. Run /reload " +
            "after adding or changing one. Templates are for reusing a prompt; skills are for " +
            "longer instructions with supporting files.",
    },
    {
        id: "extensions",
        group: "extend",
        parent: "about-extensions",
        data:
            "Extensions are TypeScript modules that add behavior to pi: commands, keyboard " +
            "shortcuts, tools, interface elements and reactions to events. qode.cli itself is pi " +
            "plus its own extensions (permissions, start screen, top bar, side panels, changes, themes, welcome, command " +
            "menu, shortcuts panel, language, this help…). User extensions go in " +
            "~/.pi/agent/extensions/ (a .ts file or a folder with index.ts), project extensions in " +
            ".pi/extensions/; /reload reloads them and `qode -e ./file.ts` tries one once. An " +
            "extension runs with full access to the computer: install only ones you trust. " +
            "Project extensions load only after the project is trusted (/trust).",
    },
    {
        id: "context-files",
        group: "extend",
        data:
            "Context files are Markdown instructions added to every request: AGENTS.md or " +
            "CLAUDE.md in the working folder and in its parent folders, plus AGENTS.md in " +
            "~/.pi/agent/ for every project. They are the place for project conventions: how to " +
            "build and test, code style, folders not to touch. Keep them short, since they use " +
            "context in every request. Run /reload after editing one. The start of the " +
            "conversation lists the files pi loaded. Advanced: .pi/APPEND_SYSTEM.md adds to the " +
            "system prompt and .pi/SYSTEM.md replaces it.",
    },
];

export function findTopic(id: string) {
    return TOPICS.find((topic) => topic.id === id);
}

export type MenuId = "root" | SubmenuId;

// The list each one opens from.
export const PARENT: Record<SubmenuId, MenuId> = {
    workflow: "root",
    guides: "workflow",
    "about-skills": "root",
    "about-mcp": "root",
    "about-extensions": "root",
};

// What can be chosen in the talk: a topic, another list, a guide or a page of the documentation
// to read, the screen of the user's add-ons, their rules, going back or typing a question.
export interface Option extends Item {
    id: TopicId | SubmenuId | GuideId | `doc:${string}` | `see:${AddonsSection}` | "my-rules" | "back" | "other";
    kind: "topic" | "menu" | "guide" | "doc" | "addons" | "my-rules" | "back" | "other";
    // For "doc": the page, or none for the first one, and its `##` section, from 1.
    page?: string;
    section?: number;
}

const topic = ({ id, group }: Topic): Option => ({
    id,
    kind: "topic",
    group: texts().groups[group],
    title: texts().topics[id].title,
});

const menu = (id: SubmenuId, group: GroupId): Option => ({
    id,
    kind: "menu",
    group: texts().groups[group],
    title: texts().menus[id],
});

const inside = (parent: SubmenuId) => TOPICS.filter((each) => each.parent === parent).map(topic);

const rules = (group: GroupId): Option => ({
    id: "my-rules",
    kind: "my-rules",
    group: texts().groups[group],
    title: texts().menus["my-rules"],
});

const doc = (entry: EntryId, page: string, section?: number): Option => ({
    id: `doc:${entry}`,
    kind: "doc",
    group: texts().groups.read,
    title: texts().entries[entry],
    page,
    ...(section !== undefined && { section }),
});

// What each of those submenus holds: what to read, null's lesson and the user's own.
const ADDONS: Record<AddonsSection, () => Option[]> = {
    skills: () => [
        doc("skills", "learn/skills"),
        doc("skills-install", "learn/skills", 3),
        doc("skills-create", "learn/skills", 4),
        doc("skills-parts", "learn/skills", 5),
    ],
    mcp: () => [doc("mcp", "learn/mcp"), doc("mcp-install", "learn/mcp", 1)],
    extensions: () => [
        doc("extensions", "learn/extensions"),
        doc("extensions-install", "learn/extensions", 2),
        doc("extensions-write", "learn/extensions", 4),
    ],
};

const addonsMenu = (section: AddonsSection): Option[] => [
    ...ADDONS[section](),
    ...inside(`about-${section}`).map((option) => ({ ...option, group: texts().groups.withNull })),
    { id: `see:${section}`, kind: "addons", group: texts().groups.yours, title: texts().see[section] },
];

const workflowMenu = (): Option[] => [
    ...inside("workflow"),
    doc("odd", "learn/odd"),
    menu("guides", "yours"),
    rules("yours"),
];

export function options(list: MenuId = "root"): Option[] {
    const t = texts();
    const back: Option = { id: "back", kind: "back", group: t.groups.other, title: t.back };
    if (list === "guides") {
        const guides = (Object.keys(GUIDES) as GuideId[]).map((id): Option => ({
            id,
            kind: "guide",
            group: t.groups[GUIDES[id].startsWith("agents/") ? "agents" : "rules"],
            title: t.guides[id],
        }));
        return [...guides, back];
    }
    if (list === "workflow") {
        return [...workflowMenu(), back];
    }
    if (list !== "root") {
        return [...addonsMenu(list.slice("about-".length) as AddonsSection), back];
    }
    const first = TOPICS.filter((each) => !each.parent).map(topic);
    // With how to use qode.cli, after its commands.
    first.splice(
        first.findIndex(({ id }) => id === "commands") + 1,
        0,
        menu("workflow", "use"),
        { id: "doc:all", kind: "doc", group: t.groups.use, title: t.docs },
    );
    // Before what else extends the agent.
    first.splice(
        first.findIndex(({ id }) => id === "templates"),
        0,
        menu("about-skills", "extend"),
        menu("about-mcp", "extend"),
        menu("about-extensions", "extend"),
    );
    return [...first, { id: "other", kind: "other", group: t.groups.other, title: t.other }];
}

// What a search from the first list looks through: also what is inside the others.
export function searchable(): Option[] {
    const all = options("root");
    const [other] = all.splice(-1);
    const addons = (["skills", "mcp", "extensions"] as const).flatMap(addonsMenu);
    return [...all, ...workflowMenu(), ...addons, other!];
}

// Searches by title and by id. "Ask something else" always comes out, at the end: what is
// searched may not be a topic.
export function filterOptions(list: Option[], search: string) {
    const text = search.trim();
    if (text === "") {
        return list;
    }
    const topics = list.filter(({ id }) => id !== "other");
    const another = list.filter(({ id }) => id === "other");
    return [...fuzzyFilter(topics, text, ({ id, title }) => `${title} ${id}`), ...another];
}
