---
name: feasibility
description: Produce a quick feasibility assessment of how difficult or easy a proposed change (or set of changes) would be to implement.
argument-hint: [description of proposed change(s)]
---

# Feasibility Assessment

Produce a high-level feasibility assessment for the proposed change(s). This is NOT an implementation plan — it is a quick sizing and complexity evaluation to help inform decision-making.

## Process

1. **Explore the codebase** to understand what already exists that is relevant to the proposed change(s). Use Explore agents in parallel if multiple areas need investigation.
2. **Identify** existing infrastructure, patterns, services, and data models that would be involved or could be reused.
3. **Assess** what would need to be built vs what already exists.
4. **Size** each change using the t-shirt scale below.

## Output

Write a markdown file to the project root called `feasibility-$ARGUMENTS.md` (slugify the arguments to create the filename, e.g. `feasibility-per-article-gifting.md`). If assessing multiple changes, use a single file with a name that covers the group (e.g. `feasibility-gifting-features.md`).

### Structure

The output file must follow this structure:

```markdown
# Feasibility Assessment: [Topic]

## Recommendation
[Lead with the answer. State the recommended approach, its t-shirt size, and a 2-3 sentence summary of why. Include a comparison table if multiple approaches were evaluated:]

| Approach | Verdict | Why |
|----------|---------|-----|
| **Recommended approach** | **Recommended** | [1 sentence] |
| Alternative | Fallback / Deferred / Ruled out | [1 sentence] |

## Context
[1-2 sentences on what is being assessed and why.]

---

## [Change Name]

**Concept:** [1 sentence describing the change.]

### What already exists
- Bullet list of relevant existing infrastructure, services, models, and patterns
- Include file paths for key files

### What would need to be built
- Bullet list or table of components that would need to be created or modified
- Note complexity (Low / Medium / High) for each component

### Verdict: [T-shirt Size]
[1 paragraph explaining the reasoning — why this size, what drives the complexity, any key risks or decisions.]

---

## Summary

| Change | Size | Key Factor |
|--------|------|------------|
| ... | ... | ... |
```

## T-shirt Sizing Scale

| Size | Label | Meaning |
|------|-------|---------|
| **XS** | Extra Small | Already exists or trivial config change. No code needed. |
| **S** | Small | Minor changes to a single area. A few files, well-understood patterns. |
| **M** | Medium | Changes across multiple files/services. Some new code, but existing patterns to follow. |
| **L** | Large | Significant new functionality. Multiple services, new data models, new UI. |
| **XL** | Extra Large | Major feature spanning many systems. New integrations, complex edge cases, multi-sprint effort. |

## Four Big Risks Analysis

Every feasibility assessment must include a **Four Big Risks** section (based on [SVPG's framework](https://www.svpg.com/four-big-risks/)). Assess each risk for the proposed change(s):

| Risk | Question | Owner |
|------|----------|-------|
| **Value** | Will users/customers actually want this? Is there evidence of demand? | Product |
| **Usability** | Can users figure out how to use it? Are there UX pitfalls? | Design |
| **Feasibility** | Can we build it with the time, skills, and technology we have? What's hard? | Engineering |
| **Viability** | Does it work for the business? Legal, monetization, go-to-market, brand, and ecosystem fit? | Product |

For each risk, rate it **Low / Medium / High** and provide 1-3 sentences of reasoning. Call out any risk that could block or significantly change the effort.

### Structure

```markdown
## Four Big Risks

### Value Risk: [Low/Medium/High]
[Does the target audience want this? Is there evidence of demand or is it speculative?]

### Usability Risk: [Low/Medium/High]
[Can users discover and use this without confusion? Are there UX precedents to follow?]

### Feasibility Risk: [Low/Medium/High]
[Can we build it? What's technically hard? Does existing infrastructure help or hinder?]

### Viability Risk: [Low/Medium/High]
[Does it fit the business model? Any legal, monetization, ecosystem, or brand concerns?]
```

## Decisions Log

Every feasibility assessment must end with a **Decisions Log** that captures decisions made during the analysis and decisions still open. This creates a durable record of *why* the assessment landed where it did, so future readers don't have to re-derive the reasoning.

### Structure

```markdown
## Decisions Log

Decisions made during the course of developing this analysis, with reasoning captured for future reference.

| # | Decision | Options considered | Chosen | Reasoning |
|---|----------|-------------------|--------|-----------|
| 1 | **[Decision name]** | (a) Option A (b) Option B | Option A | [Why this option was chosen over the others] |

### Decisions still open

| # | Decision | Context | When to resolve |
|---|----------|---------|-----------------|
| 1 | **[Decision name]** | [What needs to be decided and why it's not resolved yet] | [Phase or trigger — e.g., "Design phase", "Implementation phase", "After v1 feedback"] |
```

### Guidelines
- Log decisions as they are made during the conversation — if the user narrows scope, picks an approach, or rules something out, that's a decision.
- Capture the options that were *not* chosen, not just the winner — this prevents future re-litigation.
- Open decisions should include enough context that someone else could pick them up and resolve them.
- Keep it concise — one row per decision, reasoning in 1-2 sentences.

## Rules

- Keep it high-level. Do not produce step-by-step implementation plans.
- If something already exists and no work is needed, say so clearly.
- Call out key architectural decisions that would need to be made, but do not resolve them.
- Call out risks or unknowns that could change the sizing.
- Be honest — if something is hard, say it's hard. If it's easy, say it's easy.
