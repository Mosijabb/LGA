import * as React from "react";

/**
 * useDisclosure - Manage open/closed state for dialogs, popovers, menus, etc.
 *
 * Returns `{ open, onOpen, onClose, onToggle }` plus a `setOpen` setter.
 *
 * @example
 * ```tsx
 * const { open, onOpen, onClose } = useDisclosure(false);
 * <Button onClick={onOpen}>Open</Button>
 * <Dialog open={open} onOpenChange={onClose}>...</Dialog>
 * ```
 */
export function useDisclosure(defaultOpen = false) {
  const [open, setOpen] = React.useState(defaultOpen);

  const onOpen = React.useCallback(() => setOpen(true), []);
  const onClose = React.useCallback(() => setOpen(false), []);
  const onToggle = React.useCallback(() => setOpen((prev) => !prev), []);

  return { open, onOpen, onClose, onToggle, setOpen };
}
