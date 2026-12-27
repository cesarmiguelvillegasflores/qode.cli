---
name: qode-review
description: Review a change with four read-only subagents (risk, reliability, resilience, readability) and merge what they find. Use only when the user asks for a review.
---

# Review a change

1. Find what to review: what the user named, or else the uncommitted changes, or else what this branch adds to the one it started from. If there is nothing, say so and stop.
2. Send the four reviewers in one `qode_subagent` call: `review-risk`, `review-reliability`, `review-resilience` and `review-readability`. Each task says which change to read and what it is meant to do (the user's requirements), and nothing about what you think of it.
3. Put their reports together: one list, without repeats, the most serious first, each with `path:line` and the fix. Check the serious ones yourself before passing them on, and leave out what is not true.
4. A review changes nothing. Offer to fix what was found, and wait for the answer.

Without `qode_subagent`, review it yourself with those four looks and say that you did.
