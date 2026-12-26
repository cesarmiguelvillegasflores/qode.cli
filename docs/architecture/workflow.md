# Workflow

**Workflow** (`src/extensions/workflow/`) is how qode tells the model to work: size the task, verify it and close with its risk. The texts are not in the code (see `docs/adr/0002-methodology-in-markdown.md`).

- `rules/workflow.md` goes in the system prompt of every request, as `systemPromptOptions.sections["workflow"]`. It costs tokens in every request: a test keeps it under 600 words, and what is only needed sometimes goes in a skill.
- `skills/qode-*/SKILL.md` are pi skills, given with `resources_discover`, so pi only lists their description. That event fires at startup and on `/reload`, so turning the workflow off removes the rules at once and the skills from the next one.
- The rules must only name tools that exist. Project context files win over them, which is how a project that works on a single branch says so.
- `/qode:workflow` saves `workflow: false` in `qode.json`. It is on by default.
- Nothing here is enforced by code: permissions are the only boundary.
- `methodology.ts` finds the folders relative to itself (`../../../`), so they must be published next to `src/`.
