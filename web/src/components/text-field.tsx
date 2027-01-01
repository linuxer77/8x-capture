"use client";

import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

const box =
  "h-11 w-full rounded-control bg-surface px-3 text-base text-text ring-1 ring-inset ring-control-line " +
  "transition-shadow duration-(--dur-fast) hover:ring-text-2 " +
  "focus:outline-none focus:ring-2 focus:ring-text data-invalid:ring-danger sm:text-body";

type FieldFrameProps = {
  name: string;
  label: string;
  hint?: ReactNode;
  /** What to say when the browser's own check fails. */
  invalidMessage: string;
  serverError?: string;
  children: ReactNode;
};

function FieldFrame({ name, label, hint, invalidMessage, serverError, children }: FieldFrameProps) {
  return (
    <Field name={name} invalid={serverError ? true : undefined}>
      <FieldLabel className="mb-2 block text-small text-text">{label}</FieldLabel>
      {children}
      {serverError ? (
        <FieldError match className="mt-2 text-small text-danger">
          {serverError}
        </FieldError>
      ) : (
        <FieldError className="mt-2 text-small text-danger">{invalidMessage}</FieldError>
      )}
      {hint && <FieldDescription className="mt-2 text-small text-text-2 data-invalid:hidden">{hint}</FieldDescription>}
    </Field>
  );
}

type TextFieldProps = Omit<FieldFrameProps, "children"> & {
  type?: "text" | "email";
  autoComplete: string;
  defaultValue?: string;
  maxLength?: number;
  onEdit: () => void;
};

export function TextField({ type = "text", autoComplete, defaultValue, maxLength, onEdit, ...frame }: TextFieldProps) {
  return (
    <FieldFrame {...frame}>
      <Input
        type={type}
        required
        autoComplete={autoComplete}
        defaultValue={defaultValue}
        maxLength={maxLength}
        spellCheck={false}
        autoCapitalize={type === "email" ? "none" : undefined}
        onValueChange={onEdit}
        className={box}
      />
    </FieldFrame>
  );
}

type TextAreaProps = { name: string; label: string; defaultValue?: string };

/** Several lines, and never required. */
export function TextArea({ name, label, defaultValue }: TextAreaProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-small text-text">{label}</span>
      <textarea
        name={name}
        rows={4}
        maxLength={10_000}
        defaultValue={defaultValue}
        className="field-sizing-content block max-h-80 min-h-28 w-full resize-none rounded-control bg-surface px-3 py-2.5 text-base text-text ring-1 ring-inset ring-control-line hover:ring-text-2 focus:ring-2 focus:ring-text focus:outline-none sm:text-body"
      />
    </label>
  );
}

type PasswordFieldProps = Omit<FieldFrameProps, "children"> & {
  isNew?: boolean;
  minLength?: number;
  onEdit: () => void;
};

export function PasswordField({ isNew = false, minLength = isNew ? 10 : undefined, onEdit, ...frame }: PasswordFieldProps) {
  return (
    <FieldFrame {...frame}>
      <PasswordInput
        name={frame.name}
        required
        autoComplete={isNew ? "new-password" : "current-password"}
        onValueChange={onEdit}
        className="relative"
      >
        <PasswordInputControl
          minLength={minLength}
          maxLength={128}
          className={`${box} pr-12`}
        />
        <PasswordInputToggle
          aria-label="Show password"
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-text-2 hover:text-text"
        >
          {(state) =>
            state.visible ? (
              <EyeSlashIcon aria-hidden size={20} />
            ) : (
              <EyeIcon aria-hidden size={20} />
            )
          }
        </PasswordInputToggle>
      </PasswordInput>
    </FieldFrame>
  );
}
