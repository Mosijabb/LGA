export interface AttentionItem {
  id: string;
  type: string;
  title: string;
  description: string;
  action: { label: string; href: string };
  priority: "high" | "medium" | "low";
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  type: string;
  title: string;
  description: string;
  timestamp: string;
  href: string;
  metadata?: Record<string, unknown>;
}

export interface AutomationStatus {
  status: "running" | "active" | "paused" | "needs-attention";
  automationEnabled: boolean;
  currentStep: string | null;
  lastRun: {
    status: string;
    kind: string;
    startedAt: string;
    completedAt: string | null;
    error: string | null;
  } | null;
}