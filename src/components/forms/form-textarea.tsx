"use client";

import { Controller, type FieldPath, type FieldValues } from "react-hook-form";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { resolveFieldError } from "@/components/forms/form-field-error";

export interface FormTextareaProps<T extends FieldValues> {
  name: FieldPath<T>;
  label?: string;
  description?: string;
  error?: string;
  textareaProps?: React.TextareaHTMLAttributes<HTMLTextAreaElement>;
}

export function FormTextarea<T extends FieldValues>({ name, label, description, error, textareaProps, ...props }: FormTextareaProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      {label && <Label htmlFor={name}>{label}</Label>}
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value, ref, ...fieldProps }, fieldState: { invalid, error: rhfError } }) => {
          const message = resolveFieldError(error, rhfError);
          return (
            <>
              <Textarea
                id={name}
                ref={ref}
                value={value as string}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onBlur}
                aria-invalid={invalid || !!message}
                aria-describedby={
                  message
                    ? `${name}-error`
                    : description
                      ? `${name}-description`
                      : undefined
                }
                {...fieldProps}
                {...textareaProps}
              />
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
            </>
          );
        }}
      />
    </div>
  );
}