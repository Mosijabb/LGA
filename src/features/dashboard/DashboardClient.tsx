"use client";

import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/feedback/empty-state";
import { Separator } from "@/components/ui/separator";
import { Users, MessageSquare, Bot, Settings, Plus, BarChart3 } from "lucide-react";
import Link from "next/link";

export interface ActivityEntry {
  id: string;
  title: string;
  timestamp: string;
}

interface DashboardClientProps {
  user: { name: string | null; email: string; image: string | null; createdAt: string | Date };
  stats: { chats: number; messages: number };
  /** Recent activity rows. Empty renders the empty state. */
  recentActivity?: ActivityEntry[];
}

export function DashboardClient({
  user,
  stats,
  recentActivity = [],
}: DashboardClientProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user.name || user.email}</p>
        </div>
        <Button asChild>
          <Link href="/playground">
            <Plus className="h-4 w-4 mr-2" /> New Chat
          </Link>
        </Button>
      </div>

      <Separator />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Chats</CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardBody>
            <div className="text-2xl font-bold">{stats.chats}</div>
            <p className="text-xs text-muted-foreground">Conversations started</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardBody>
            <div className="text-2xl font-bold">{stats.messages}</div>
            <p className="text-xs text-muted-foreground">Total messages exchanged</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Member Since</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardBody>
            <div className="text-2xl font-bold">{new Date(user.createdAt).toLocaleDateString()}</div>
            <p className="text-xs text-muted-foreground">Account created</p>
          </CardBody>
        </Card>
      </div>

      <Separator />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Quick Actions</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/playground">
                <Bot className="h-4 w-4 mr-2" /> New AI Chat
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href="/settings">
                <Settings className="h-4 w-4 mr-2" /> Settings
              </Link>
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Bot className="h-4 w-4" /> Recent Activity</CardTitle>
          </CardHeader>
          <CardBody className="space-y-3">
            {recentActivity.length === 0 ? (
              <EmptyState
                title="No activity yet"
                description="Start a chat and it will show up here."
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link href="/playground">New chat</Link>
                  </Button>
                }
              />
            ) : (
              <>
                {recentActivity.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{entry.title}</p>
                        <p className="text-sm text-muted-foreground">{entry.timestamp}</p>
                      </div>
                    </div>
                    <Badge variant="neutral">OpenRouter</Badge>
                  </div>
                ))}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}