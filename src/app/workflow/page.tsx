"use client";

import { useState } from "react";
import { z } from "zod";
import Link from "next/link";

import { Stepper } from "@/components/ui/stepper";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormProvider, FormInput, FormSelect, FormCheckbox } from "@/components/forms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const steps = [
  { label: "Personal Info" },
  { label: "Account Details" },
  { label: "Preferences" },
  { label: "Review" },
] as const;

type StepId = (typeof steps)[number]["label"];

const step1Schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
});

const step2Schema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const step3Schema = z.object({
  notifications: z.boolean(),
  timezone: z.string().min(1, "Please select a timezone"),
});

const allStepSchemas: Record<StepId, z.ZodType<unknown>> = {
  "Personal Info": step1Schema,
  "Account Details": step2Schema,
  Preferences: step3Schema,
  Review: z.object({}),
};

function StepContent({ step }: { step: StepId }) {
  switch (step) {
    case "Personal Info":
      return (
        <div className="space-y-4">
          <FormInput
            name="name"
            label="Full Name"
            inputProps={{ placeholder: "John Doe", required: true, autoComplete: "name" }}
          />
          <FormInput
            name="email"
            label="Email Address"
            inputProps={{
              type: "email",
              placeholder: "you@example.com",
              required: true,
              autoComplete: "email",
            }}
          />
        </div>
      );
    case "Account Details":
      return (
        <div className="space-y-4">
          <FormInput
            name="username"
            label="Username"
            inputProps={{ placeholder: "@johndoe", required: true, autoComplete: "username" }}
          />
          <FormInput
            name="password"
            label="Password"
            inputProps={{
              type: "password",
              placeholder: "••••••••",
              required: true,
              autoComplete: "new-password",
            }}
          />
        </div>
      );
    case "Preferences":
      return (
        <div className="space-y-4">
          <FormCheckbox
            name="notifications"
            label="Enable notifications"
            description="Receive an email when something important happens."
          />
          <FormSelect
            name="timezone"
            label="Timezone"
            placeholder="Select a timezone"
            options={[
              { value: "UTC", label: "UTC" },
              { value: "America/New_York", label: "Eastern Time" },
              { value: "America/Los_Angeles", label: "Pacific Time" },
              { value: "Europe/London", label: "London Time" },
            ]}
          />
        </div>
      );
    case "Review":
      return (
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Personal Info</span>
            <span className="text-foreground">Completed</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Account Details</span>
            <span className="text-foreground">Completed</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Preferences</span>
            <span className="text-foreground">Completed</span>
          </div>
        </div>
      );
    default:
      return null;
  }
}

export default function WorkflowPage() {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStep = steps[activeStepIndex];
  const stepId: StepId = activeStep!.label;
  const canGoNext = activeStepIndex < steps.length - 1;
  const canGoPrevious = activeStepIndex > 0;

  const goToPrevious = () => {
    setError(null);
    setActiveStepIndex((prev) => prev - 1);
  };

  const advance = async () => {
    setError(null);

    if (canGoNext) {
      setCompletedSteps((prev) => {
        if (prev.includes(activeStepIndex)) return prev;
        return [...prev, activeStepIndex];
      });
      setActiveStepIndex((prev) => prev + 1);
      return;
    }

    try {
      await new Promise((resolve, reject) => {
        setTimeout(() => {
          if (Math.random() < 0.9) {
            resolve(void 0);
          } else {
            reject(new Error("Server temporarily unavailable. Please try again."));
          }
        }, 800);
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed. Please try again.");
    }
  };

  if (submitted) {
    return (
      <div className="max-w-md mx-auto py-12 px-4">
        <Card className="border-success bg-success/5">
          <CardBody className="text-center py-8">
            <div className="flex size-16 items-center justify-center rounded-full bg-success text-success-foreground mx-auto mb-4">
              <span className="text-2xl">✓</span>
            </div>
            <CardTitle>Workflow Complete</CardTitle>
            <CardDescription>
              Your information has been submitted successfully.
            </CardDescription>
          </CardBody>
          <CardBody className="pt-0">
            <Button asChild className="w-full">
              <Link href="/">Start Over</Link>
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Setup Workflow</h1>
        <p className="text-muted-foreground mt-2">
          Complete the four steps below to set up your account.
        </p>
      </div>

      <Stepper steps={steps} activeStep={activeStepIndex} completedSteps={completedSteps} />

      <div className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle>{activeStep!.label}</CardTitle>
            <CardDescription>Step {activeStepIndex + 1} of {steps.length}</CardDescription>
          </CardHeader>
          <CardBody className="pt-0">
            {error ? (
              <Alert variant="danger">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <FormProvider
              config={{
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                schema: allStepSchemas[stepId] as z.ZodType<any>,
                defaultValues: {},
                onSubmit: advance,
              }}
            >
              {(f) => (
                <form onSubmit={f.onSubmit} className="space-y-6">
                  <StepContent step={stepId} />

                  <div className="flex items-center justify-between pt-6">
                    {canGoPrevious ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={goToPrevious}
                        disabled={f.formState.isSubmitting}
                      >
                        Previous
                      </Button>
                    ) : null}

                    <div className="flex items-center gap-2">
                      {canGoNext ? (
                        <Button
                          type="submit"
                          disabled={f.formState.isSubmitting}
                        >
                          {f.formState.isSubmitting ? "Processing…" : "Next"}
                        </Button>
                      ) : (
                        <Button
                          type="submit"
                          disabled={f.formState.isSubmitting}
                        >
                          {f.formState.isSubmitting ? "Submitting…" : "Finish"}
                        </Button>
                      )}
                    </div>
                  </div>
                </form>
              )}
            </FormProvider>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
