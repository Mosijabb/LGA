"use client";

import { useForm } from "react-hook-form";

/**
 * useFormReset - Provide a `resetForm` function that resets a React Hook Form
 * to its default values, optionally calling an onReset callback.
 *
 * @param defaultValues - The default form values to reset to
 * @param onReset - Optional callback called after reset with the default values
 *
 * @returns The RHF form instance augmented with `resetForm`
 *
 * ## Usage
 *
 * ```tsx
 * const { resetForm, ...form } = useFormReset(
 *   { name: "", email: "" },
 *   () => console.log("form reset")
 * );
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFormReset(defaultValues: any, onReset?: () => void) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<any>({
    defaultValues,
    mode: "onBlur",
  });

  const resetForm = () => {
    form.reset(defaultValues);
    if (onReset) {
      onReset();
    }
  };

  return { ...form, resetForm };
}
