---
name: grill-in-subagent
description:
  Run a grilling interview inside a dedicated subagent that talks directly to the user and reports
  back once finished. Use when the user asks to grill in a subagent or keep an interview out of the
  parent conversation context.
---

Keep interactive grilling out of the parent conversation by delegating it to a `self` subagent that
interviews the user directly in its own thread.

## Steps

1. **Spawn the subagent** with `invoke_subagent` (`TypeName: "self"`, a short task-specific `Role`).
   Include in its prompt:
   - The goal, scope, and deliverable to produce after the interview settles.
   - An instruction to read `.agents/skills/grilling/SKILL.md` and any task-relevant skills (for
     example, `writing-for-agents` or `domain-modeling`).
   - This communication contract:
     - Talk directly to the user in your own conversation for every grilling round and wait there
       for their replies.
     - Send a final report to the parent only once, after the user confirms shared understanding and
       the deliverable is complete: include only the deliverable paths (or settled decisions) and a
       two-sentence summary.
2. **Hand off with a link**: reply to the user with a clickable link to the subagent
   (`[Role](conversation://<conversationId>)`) so they can open it directly.
3. **Stay quiet between rounds**: if the system notifies you that the subagent went idle mid-grill,
   post at most a one-line pointer linking back to the subagent. Leave all questions and answers in
   the subagent thread.
4. **Receive the final result**: once the subagent reports completion, briefly confirm the outcome
   and continue the parent task using the created deliverable.
