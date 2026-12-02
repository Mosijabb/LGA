import { PlaygroundClient } from "./PlaygroundClient";

/**
 * Public AI Playground route. No authentication is required in this template;
 * authentication is an optional extension per the architecture spec.
 *
 * Chat history is kept in client-side state only. Future applications can
 * wire this up to their own data layer.
 */
export default function PlaygroundPage() {
  return <PlaygroundClient />;
}