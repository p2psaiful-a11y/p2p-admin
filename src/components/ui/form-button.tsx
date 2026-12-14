"use client";
import { useState } from "react";
import { Button, type ButtonProps } from "./button";
import { FormDialog } from "./form-dialog";

type DialogProps = Omit<React.ComponentProps<typeof FormDialog>, "open" | "onClose">;

/** A button that opens a FormDialog. */
export function FormButton({ children, variant, size, className, defaultOpen, ...dialog }: DialogProps & { children: React.ReactNode; variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; className?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)} type="button">
        {children}
      </Button>
      <FormDialog {...dialog} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
