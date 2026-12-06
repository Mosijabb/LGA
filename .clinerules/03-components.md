# 03 — Components

- Reuse existing components; do not duplicate UI primitives.
- Use Radix primitives for complex, interactive behaviour (dialog, menu, tabs, popover, switch,
  checkbox, tooltip).
- Keep components typed, predictable and documented with props and a usage example.
- Do not build a generic component with a pile of unrelated boolean props.
- Do not put application-specific business logic into generic UI components.
- Primitives to build per DESIGN.md: DataTable, SplitPane, StatusBadge, ScoreBadge, StageBadge, Timeline, ActivityItem, AttentionItem, DiffView, EmptyState, InlineError, Skeleton, Sheet, Tooltip, Tabs, KeyboardShortcutHint.
- Every AI-generated result labeled "AI-generated" with badge; editable/reviewable.
- WCAG AA in both themes. Visible focus. Keyboard-first. Labels for all icon buttons.