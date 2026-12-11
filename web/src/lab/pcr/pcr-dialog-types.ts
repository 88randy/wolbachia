import type { PcrDetail } from "./pcr-api";

export interface ControlledProps {
  batch: PcrDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}
