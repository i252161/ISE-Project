# AGENTS.md

The project's coding-agent instructions are kept in [`agent.md`](agent.md), which is titled "AGENTS.md". It is the single source: this file only points to it, so the two cannot drift apart.

`agent.md` covers:

- §1 project intent and §2 source documents and their precedence;
- §3 the closed module inventory and §4 dependency rules (checked by `npm --prefix server run check:boundaries`);
- §5–§8 responsibilities, constraints, agreed technologies and project structure;
- §9 actions that need human approval and §10–§11 handling ambiguity and open items;
- §12 the approved D4 scope and the deferred slices that must not be built.

Read it together with `PRD.md`, `architecture.md`, the ADRs (`ADR-001` to `ADR-007`) and `plan.md`.
