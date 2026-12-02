"use client";

import { useController, type FieldPath, type FieldValues } from "react-hook-form";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { resolveFieldError } from "@/components/forms/form-field-error";

interface FormSwitchProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  switchProps?: Omit<React.ComponentProps<typeof Switch>, "checked" | "onCheckedChange" | "id" | "aria-invalid" | "aria-describedby" | "onBlur">;
}

export function FormSwitch<T extends FieldValues>({ name, label, description, error, switchProps, ...props }: FormSwitchProps<T>) {
  const { fieldState, field } = useController<T, FieldPath<T>>({ name });
  const message = resolveFieldError(error, fieldState.error);
  const invalid = fieldState.invalid || !!message;

  return (
    <div className="space-y-1.5" {...props}>
      <div className="flex items-center gap-3">
        <Switch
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
          {...switchProps}
        />
        <Label htmlFor={name} className="cursor-pointer">{label}</Label>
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