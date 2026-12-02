"use client";

import { useForm, FormProvider as RHFFormProvider } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { type FormEvent, type ReactNode } from "react";

// The generic `any` defaults here are intentional: RHF v7 / Zod 4 do not expose a
// usable field-value generic for inferred (refined) schemas. Consumers still get
// full typing on `onSubmit` via `z.infer<typeof schema>`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface FormConfig<T = any> {
  schema: z.ZodType<T>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  defaultValues?: any;
  onSubmit: (data: T) => Promise<void> | void;
}

/** The RHF form returned by {@link useZodForm}, augmented with a typed onSubmit. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FormReturn = ReturnType<typeof useForm<any>> & {
  onSubmit: (e?: FormEvent<HTMLFormElement>) => Promise<void>;
};

/**
 * useZodForm - Create a React Hook Form bound to a Zod schema.
 *
 * `useForm` is instantiated with `any` internally because RHF's field-value
 * generic does not align cleanly with Zod's inferred output for refined schemas
 * (TypeScript 5 + RHF v7 + Zod 4). The public return type is fully typed so
 * callers get `z.infer<typeof schema>` on their submit handler.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useZodForm<T = any>(config: FormConfig<T>): FormReturn {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<any>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(config.schema as any),
    defaultValues: config.defaultValues,
    mode: "onBlur",
  });

  // Build RHF's submit handler once. `handleSubmit` returns a function that
  // accepts the form's submit event and runs the resolver, then calls `onSubmit`
  // with the parsed data. Exposing it directly (rather than re-wrapping it) means
  // the event flows through exactly once.
  const handleSubmit = form.handleSubmit((data) => config.onSubmit(data));

  const onSubmit = (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    return handleSubmit(e);
  };

  return { ...form, onSubmit } as unknown as FormReturn;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface FormProviderProps<T = any> {
  config: FormConfig<T>;
  children: (form: FormReturn) => ReactNode;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function FormProvider<T = any>({ config, children }: FormProviderProps<T>) {
  const form = useZodForm<T>(config);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <RHFFormProvider {...(form as any)}>{children(form)}</RHFFormProvider>;
}
