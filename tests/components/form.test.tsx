// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useFormContext } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { FormCheckbox, FormInput, FormProvider } from "@/components/forms";

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email"),
  agreed: z.boolean(),
});

const defaultValues = { name: "", email: "", agreed: false };

/**
 * These components are built on RHF `Controller`, which requires form context,
 * so they must be rendered inside `FormProvider` (the documented usage). This
 * guards that contract: validation blocks submit, and valid data reaches
 * `onSubmit` with the parsed values.
 */
describe("FormProvider + form components", () => {
  it("blocks submit until required fields validate, then submits parsed data", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();

    render(
      <FormProvider config={{ schema, defaultValues, onSubmit }}>
        {(f) => (
          <form onSubmit={f.onSubmit}>
            <FormInput name="name" label="Name" />
            <FormInput name="email" label="Email" inputProps={{ type: "email" }} />
            <FormCheckbox name="agreed" label="I agree" />
            <button type="submit">Next</button>
          </form>
        )}
      </FormProvider>
    );

    // Submitting with empty required fields must NOT call onSubmit.
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/name must be at least/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText("Name"), "Test User");
    await user.type(screen.getByLabelText("Email"), "test@example.com");
    await user.click(screen.getByRole("checkbox", { name: /i agree/i }));
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      name: "Test User",
      email: "test@example.com",
      agreed: true,
    });
  });

  it("provides form context (watch) to the render prop", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();

    function Consumed() {
      const { watch } = useFormContext<z.infer<typeof schema>>();
      return <span data-testid="value">{watch("name")}</span>;
    }

    render(
      <FormProvider config={{ schema, defaultValues, onSubmit }}>
        {(f) => (
          <form onSubmit={f.onSubmit}>
            <FormInput name="name" label="Name" />
            <FormInput name="email" label="Email" inputProps={{ type: "email" }} />
            <FormCheckbox name="agreed" label="I agree" />
            <Consumed />
            <button type="submit">Go</button>
          </form>
        )}
      </FormProvider>
    );

    await user.type(screen.getByLabelText("Name"), "Hello");
    await waitFor(() => expect(screen.getByTestId("value")).toHaveTextContent("Hello"));

    // Fill the remaining required fields so the submit is valid.
    await user.type(screen.getByLabelText("Email"), "hello@example.com");
    await user.click(screen.getByRole("checkbox", { name: /i agree/i }));
    await user.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});