# Synapse / GROVE product direction

## Product vision

Synapse is a calm workspace for learning and delivering work. A course, research question, or personal project can each hold goals, tasks, notes, resources, sessions, and reflections. The user stays in control: the product helps them decide what to do and remember what they learn, while AI makes suggestions that are visible, editable, and easy to dismiss.

For the existing product, keep **GROVE** as the user-facing identity and treat **Synapse** as the product direction unless a later naming decision says otherwise. This preserves the established forest atmosphere while evolving the product from a study companion into a unified knowledge-work space.

## Product principles

- **One system for learning and doing:** A course and a project share goals, tasks, resources, deadlines, and progress. Study-specific features such as recall and review remain purpose-built.
- **Assist, don’t take over:** AI proposes drafts and next steps. The user reviews, edits, accepts, or dismisses them.
- **Make progress legible:** Show the next useful action, upcoming commitments, and meaningful progress without turning the interface into a metrics dashboard.
- **Capture first, organize later:** Quick capture should work on mobile and tolerate offline use; the user can route an item when convenient.
- **Reveal complexity progressively:** Start with a focused Today view and simple task lists. Offer hierarchy, alternate views, and planning controls when needed.

## Recommended MVP

### P0 — unify the current foundation

1. **Today dashboard:** A concise agenda combining due tasks, planned study, review cards, upcoming events, and a continue button for the user's active course or project. Keep prioritization explainable and user-adjustable.
2. **Shared work containers:** Use courses and projects as containers for goals, tasks, notes/resources, and activity. Allow a task to belong to either without forcing a new project-management model on existing study flows.
3. **Task basics:** Create, edit, complete, prioritize, set due dates, and group tasks under a goal or milestone. Start with list and simple board views; defer complex dependencies and Gantt planning.
4. **Study loop:** Preserve flashcard review and add a clear path from notes to editable cards, then scheduled review. Include a lightweight quiz/self-test and a short “teach it back” reflection.
5. **Capture and resources:** One quick-capture entry point for text, links, and tasks, with an inbox for untriaged items. Keep existing notes and research pages accessible from the same workspace.
6. **Focus sessions:** A timer with optional task/course/project association, a session log, and a short completion reflection. No coercive streaks or punitive reminders.
7. **Navigation and theme:** Retain the capsule as the main mode switcher, the collapsible sidebar for hierarchy, and GROVE's forest/mint palette. Make the existing auto/day/night theme setting consistent across surfaces and capsule states.

### P1 — deepen planning and review

- Calendar time blocks that can be linked to tasks or study goals, with user-confirmed schedule suggestions.
- Milestones, effort estimates, recurring work, and a project timeline view.
- Weekly review with completed work, postponed items, review health, and editable suggested priorities.
- Better resource handling for PDFs and transcripts, subject to the app's existing storage and backend contracts.
- Shared study pods and shared projects with clear ownership and permissions.

### Later

- Task dependencies, advanced project reporting, and multi-person workflow automation.
- Sophisticated adaptive planning that changes schedules automatically. Keep any schedule changes opt-in and reviewable.

## Navigation structure

### Main capsule modes

Keep the current capsule navigation as the global mode switcher. Recommended five destinations:

| Mode | Purpose | Existing GROVE entry points |
| --- | --- | --- |
| **Home** | Today, capture, next actions, brief progress | `/` |
| **Study** | Courses, flashcards, quizzes, focus sessions | `/study` |
| **Planner** | Calendar, tasks, milestones, time blocks | `/calendar` and `/tasks` |
| **Research** | Notes, encyclopedia/research, resources | `/research` and `/notes` |
| **Projects** | Project spaces, task boards, milestones | `/projects` |

Keep profile, settings, connected apps, and focus mode in the existing profile/menu controls rather than adding them as primary modes. Avoid duplicate labels such as Calendar and Planner competing in the capsule; Calendar can remain a familiar page title inside Planner.

### Collapsible sidebar

Use the sidebar for context and hierarchy, not as a second global navigation. Its contents should respond to the active mode and show pinned/recent items first:

- **Study:** courses and subjects, with course goals and recent materials.
- **Projects:** active projects, milestones, and project templates.
- **Research:** note folders, saved resources, and recent pages.
- A compact **Inbox** and **Favorites** area available from every mode.

On small screens, keep the capsule and provide a compact context selector or drawer for hierarchy. Focus mode hides the sidebar, secondary actions, and most global chrome while keeping a clear exit and the active task/session visible.

## AI insertion points

AI belongs in existing workflows as a draft-producing assistant, not as a separate destination.

| Entry point | Suggested first behavior | User control and presentation |
| --- | --- | --- |
| **Study tools** | Draft flashcards or a short quiz from selected notes or text | Preview, edit, select, and save individual items; label generated drafts as AI-assisted |
| **Notes / research** | Summarize a selected note or extract candidate recall prompts | Show the source note and generated result together; never overwrite the original |
| **Project goal** | Propose a task breakdown and milestone outline | Add only after review; allow editing, reordering, and partial acceptance |
| **Today** | Explain a small set of suggested priorities using due dates and the user's plan | Show the reasons and allow dismissal or reprioritization; do not silently move calendar events |
| **Focus session** | Offer an optional hint or Socratic question when requested | Keep quiet by default and make the interaction dismissible |
| **Capture inbox** | Suggest whether an item is a note, task, or card | Keep the original text intact and require confirmation before routing |

### AI trust requirements

- Mark generated content with a subtle “AI suggestion” label or visual marker distinct from user-authored content.
- Keep every result editable and provide a simple discard action.
- Show which user-selected material informed a summary, quiz, or card set.
- Do not infer private context from unrelated workspaces or send content to an AI service without the product's disclosed consent and privacy controls.
- Treat AI implementation as a separate backend integration. The frontend should consume the agreed API contract; do not implement AI services in the React client or add a new Python/TypeScript AI backend as part of this product spec.

## Visual direction

### Default: Forest Quiet

Keep GROVE's recognizable forest, mint, ivory, and stone identity. Refine dark mode with layered charcoal surfaces, warm readable text, muted sage/mint actions, and stone secondary text. Avoid pure black and highly saturated accents.

Use functional accents consistently:

- Study and primary actions: muted mint or teal.
- Projects and milestones: muted violet/indigo, used sparingly.
- Completed work: soft green.
- Deadlines needing attention: warm amber or clay.
- Destructive actions: muted rose.
- AI-assisted drafts: restrained marker or dashed outline plus a text label, never color alone.

Maintain the existing system-following theme behavior and manual override. Day mode can lean toward warm paper and ivory; night mode can use deep forest charcoal. Verify capsule SVG surfaces, active states, text contrast, and focus states in both.

## Rollout and success signals

Ship in this order: consolidate navigation and Today; connect tasks with course/project context; improve the note-to-recall loop; add focus-session logging; then add AI drafts at the points above. This sequence makes the shared workflow useful before introducing more automation.

Track whether users can quickly capture and find work, complete planned sessions, return to due cards, and finish tasks tied to a course or project. Evaluate AI by accepted/edited/dismissed suggestions and user feedback, not by generation volume. Keep metrics aggregate and transparent.

## Existing foundation to build on

The current React/Vite app already has a capsule navbar, collapsible workspace sidebar, focus mode, theme switching, Home, Study Tools, Projects, Schedule/Calendar/Tasks, Notes, Research/Encyclopedia, and settings. The MVP above reorganizes and connects those capabilities; it does not require replacing the current frontend or backend contracts. Confirm exact backend support before committing to new persistence or collaboration behavior.
