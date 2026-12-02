"use client";

import { useController, type FieldPath, type FieldValues } from "react-hook-form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { resolveFieldError } from "@/components/forms/form-field-error";

export interface FormOption {
  label: string;
  value: string;
}

export interface FormSelectProps<T extends FieldValues> {
  name: FieldPath<T>;
  label: string;
  description?: string;
  error?: string;
  options: FormOption[];
  placeholder?: string;
  selectProps?: React.ComponentProps<typeof SelectTrigger>;
}

export function FormSelect<T extends FieldValues>({ name, label, description, error, options, placeholder, selectProps, ...props }: FormSelectProps<T>) {
  const { fieldState, field } = useController<T, FieldPath<T>>({ name });
  const message = resolveFieldError(error, fieldState.error);
  const invalid = fieldState.invalid || !!message;

  return (
    <div className="space-y-1.5" {...props}>
      <Label htmlFor={name}>{label}</Label>
      <Select
        value={field.value !== undefined && field.value !== null ? String(field.value) : undefined}
        onValueChange={(val) => field.onChange(val)}
      >
        <SelectTrigger
          id={name}
          onBlur={field.onBlur}
          aria-invalid={invalid}
          aria-describedby={
            message
              ? `${name}-error`
              : description
                ? `${name}-description`
                : undefined
          }
          {...selectProps}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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
