"use client";

import { Controller, type FieldPath, type FieldValues } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveFieldError } from "@/components/forms/form-field-error";

interface FormInputProps<T extends FieldValues> {
  name: FieldPath<T>;
  label?: string;
  description?: string;
  error?: string;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
}

export function FormInput<T extends FieldValues>({ name, label, description, error, inputProps, ...props }: FormInputProps<T>) {
  return (
    <div className="space-y-1.5" {...props}>
      {label && <Label htmlFor={name}>{label}</Label>}
      <Controller
        name={name}
        render={({ field: { onChange, onBlur, value, ref, ...fieldProps }, fieldState: { invalid: rhfInvalid, error: rhfError } }) => {
          const message = resolveFieldError(error, rhfError);
          const invalid = rhfInvalid || !!message;
          return (
            <>
              <Input
                id={name}
                ref={ref}
                value={value as string}
                onChange={(e) => onChange(e.target.value)}
                onBlur={onBlur}
                aria-invalid={invalid}
                aria-describedby={
                  message
                    ? `${name}-error`
                    : description
                      ? `${name}-description`
                      : undefined
                }
                {...fieldProps}
                {...inputProps}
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

/** `aria-invalid` is true for a validation error or a RHF-invalid field. */