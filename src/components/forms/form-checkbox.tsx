"use client";

import { useController, type FieldPath, type FieldValues } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { resolveFieldError } from "@/components/forms/form-field-error";

interface FormCheckboxProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  checkboxProps?: Omit<React.ComponentProps<typeof Checkbox>, "checked" | "onCheckedChange" | "id" | "aria-invalid" | "aria-describedby" | "onBlur">;
}

export function FormCheckbox<T extends FieldValues>({ name, label, description, error, checkboxProps, ...props }: FormCheckboxProps<T>) {
  // `useController` gives the current `fieldState` so the validation message can
  // be rendered next to the control. We intentionally do not forward `field.ref`
  // here: Radix Checkbox owns its own focus wiring, and the lint rule forbids
  // reading refs during render.
  const { fieldState, field } = useController<T, FieldPath<T>>({ name });
  const message = resolveFieldError(error, fieldState.error);
  const invalid = fieldState.invalid || !!message;

  return (
    <div className="space-y-1.5" {...props}>
      <div className="flex items-start gap-3">
        <Checkbox
          id={name}
          checked={field.value as boolean}
          onCheckedChange={(checked) => field.onChange(checked)}
          onBlur={field.onBlur}
          aria-invalid={invalid}
          aria-describedby={
            message
              ? `${name}-error`
              : description
                ? `${name}-description`
                : undefined
          }
          {...checkboxProps}
        />
        <Label htmlFor={name} className="mt-1.5 cursor-pointer">
          {label}
        </Label>
      </div>
      {description && !message && (
        <p id={`${name}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {message && (
        <p id={`${name}-error`} className="text-sm text-danger" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}