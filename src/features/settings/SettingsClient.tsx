"use client";

import { useState } from "react";
import Image from "next/image";
import { z } from "zod";
import { FormInput, FormTextarea, FormSwitch, useZodForm } from "@/components/forms";
import { FormProvider as RhfFormProvider } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "@/lib/feedback/toast";
import { User, Lock, Shield, Bell } from "lucide-react";

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100).optional(),
  bio: z.string().max(500).optional(),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(8, "Current password is required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

const notificationsSchema = z.object({
  emailNotifications: z.boolean(),
  marketingEmails: z.boolean(),
  securityAlerts: z.boolean(),
});

interface SettingsClientProps {
  user: { name: string | null; email: string; image: string | null; emailVerified: string | Date | null; createdAt: string | Date };
}

const tabs = [
  { id: "profile", label: "Profile", icon: User },
  { id: "password", label: "Password", icon: Lock },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "danger", label: "Danger Zone", icon: Shield },
] as const;

type TabId = (typeof tabs)[number]["id"];

export function SettingsClient({ user }: SettingsClientProps) {
  const [activeTab, setActiveTab] = useState<TabId>("profile");

  const profileForm = useZodForm({
    schema: profileSchema,
    defaultValues: { name: user.name || "", bio: "" },
    onSubmit: async (_data) => {
      // Settings persistence is an application concern; this template keeps
      // settings in client-side state only. Future applications wire this to
      // their own API.
      toast.success("Profile updated (demo — not persisted)");
    },
  });

  const passwordForm = useZodForm({
    schema: passwordSchema,
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    onSubmit: async (_data) => {
      toast.success("Password changed (demo — not persisted)");
      passwordForm.reset();
    },
  });

  const notificationsForm = useZodForm({
    schema: notificationsSchema,
    defaultValues: { emailNotifications: true, marketingEmails: false, securityAlerts: true },
    onSubmit: async (_data) => {
      toast.success("Notifications updated (demo — not persisted)");
    },
  });

  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    if (!confirm("This will permanently delete your account and all data. Are you sure?")) return;
    if (!prompt("Type 'DELETE' to confirm")) return;

    setIsDeleting(true);
    toast.success("Account deleted (demo — not persisted)");
    setIsDeleting(false);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">Manage your account settings and preferences</p>
      </div>

      <div className="flex gap-4 border-b border-border mb-6 flex-wrap">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-colors ${
              activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "profile" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" /> Profile
            </CardTitle>
            <CardDescription>Update your personal information</CardDescription>
          </CardHeader>
          <CardBody>
            <form onSubmit={profileForm.onSubmit} className="space-y-4">
              <RhfFormProvider {...profileForm}>
                <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center">
                  {user.image ? (
                    <Image src={user.image} alt={user.name || "Avatar"} width={80} height={80} className="h-20 w-20 rounded-full" />
                  ) : (
                    <span className="text-2xl font-bold text-primary">
                      {(user.name || user.email)[0]?.toUpperCase() || "U"}
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="font-medium">{user.name || "No name set"}</p>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                </div>
              </div>

              <Separator className="my-4" />

              <FormInput
                name="name"
                label="Display Name"
                description="This is how others will see you"
                inputProps={{ placeholder: "Your name" }}
              />

              <FormTextarea
                name="bio"
                label="Bio"
                description="A short description about yourself (max 500 characters)"
                textareaProps={{ placeholder: "Tell us about yourself..." }}
              />

              <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                {profileForm.formState.isSubmitting ? "Saving..." : "Save Changes"}
              </Button>
              </RhfFormProvider>
            </form>
          </CardBody>
        </Card>
      )}

      {activeTab === "password" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" /> Change Password
            </CardTitle>
            <CardDescription>Update your password. You need to enter your current password.</CardDescription>
          </CardHeader>
          <CardBody>
            <form onSubmit={passwordForm.onSubmit} className="space-y-4">
              <RhfFormProvider {...passwordForm}>
                <FormInput
                  name="currentPassword"
                  label="Current Password"
                  inputProps={{ type: "password", placeholder: "Enter your current password" }}
                />
                <FormInput
                  name="newPassword"
                  label="New Password"
                  inputProps={{ type: "password", placeholder: "Enter new password (min 8 characters)" }}
                />
                <FormInput
                  name="confirmPassword"
                  label="Confirm New Password"
                  inputProps={{ type: "password", placeholder: "Confirm your new password" }}
                />
                <Button type="submit" disabled={passwordForm.formState.isSubmitting}>
                  {passwordForm.formState.isSubmitting ? "Changing..." : "Change Password"}
                </Button>
              </RhfFormProvider>
            </form>
          </CardBody>
        </Card>
      )}

      {activeTab === "notifications" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" /> Notifications
            </CardTitle>
            <CardDescription>Choose the emails you want to receive</CardDescription>
          </CardHeader>
          <CardBody>
            <form onSubmit={notificationsForm.onSubmit} className="space-y-4">
              <RhfFormProvider {...notificationsForm}>
                <div className="space-y-3">
                  <FormSwitch
                    name="emailNotifications"
                    label="Email Notifications"
                    description="Receive email notifications for important updates"
                  />
                  <FormSwitch
                    name="marketingEmails"
                    label="Marketing Emails"
                    description="Receive occasional product updates and tips"
                  />
                  <FormSwitch
                    name="securityAlerts"
                    label="Security Alerts"
                    description="Get notified about suspicious login attempts and security changes"
                  />
                </div>
                <Button type="submit" disabled={notificationsForm.formState.isSubmitting}>
                  {notificationsForm.formState.isSubmitting ? "Saving..." : "Save Preferences"}
                </Button>
              </RhfFormProvider>
            </form>
          </CardBody>
        </Card>
      )}

      {activeTab === "danger" && (
        <Card className="border-danger/25">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-danger">
              <Shield className="h-5 w-5" /> Danger Zone
            </CardTitle>
            <CardDescription>Irreversible and destructive actions</CardDescription>
          </CardHeader>
          <CardBody>
            <Alert variant="danger">
              <AlertTitle>Danger Zone</AlertTitle>
              <AlertDescription>
                Once you delete your account, there is no going back. All your chats, messages, and data will be
                permanently removed.
              </AlertDescription>
            </Alert>

            <div className="mt-6 flex items-center justify-between gap-4 p-4 border rounded-lg bg-muted">
              <div>
                <p className="font-medium">Delete Account</p>
                <p className="text-sm text-muted-foreground">Permanently delete your account and all data</p>
              </div>
              <Button variant="danger" disabled={isDeleting} onClick={handleDeleteAccount}>
                {isDeleting ? "Deleting..." : "Delete Account"}
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
