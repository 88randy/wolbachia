import type { ReactNode } from "react";
import { Button } from "../ui/Button";

interface W53WeekStepProps {
  label: string;
  week: string | undefined;
  onChange: (week: string) => void;
  children: ReactNode;
}

export function W53WeekStep({ label, week, onChange, children }: W53WeekStepProps) {
  const step = () => {
    if (week) onChange(week);
  };
  return (
    <Button variant="secondary" aria-label={label} disabled={week === undefined} onClick={step}>
      {children}
    </Button>
  );
}
