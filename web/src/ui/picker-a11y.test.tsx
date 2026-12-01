import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderWithI18n } from "../test/render-with-i18n";
import { Combobox } from "./Combobox";
import { DateField } from "./DateField";

test("the combobox points at its open popup and drops the reference when closed", async () => {
  await renderWithI18n(
    <Combobox
      id="picker"
      ariaLabel="Centro"
      value=""
      options={[{ value: "a", label: "Alpha" }]}
      onValueChange={() => undefined}
    />,
  );
  const trigger = screen.getByRole("combobox", { name: "Centro" });
  expect(trigger.getAttribute("aria-controls")).toBeNull();
  await userEvent.click(trigger);
  const popupId = trigger.getAttribute("aria-controls");
  expect(popupId).not.toBeNull();
  expect(document.getElementById(popupId ?? "")?.contains(screen.getByRole("option"))).toBe(true);
});

test("a short combobox selects with arrows and Enter and restores its trigger focus", async () => {
  const user = userEvent.setup();
  const choose = vi.fn();
  await renderWithI18n(
    <Combobox
      id="keyboard-picker"
      ariaLabel="Centro"
      value=""
      options={[
        { value: "a", label: "Alpha" },
        { value: "b", label: "Beta" },
      ]}
      onValueChange={choose}
    />,
  );
  const trigger = screen.getByRole("combobox", { name: "Centro" });
  trigger.focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("option", { name: "Alpha" });
  await user.keyboard("{ArrowDown}{Enter}");
  expect(choose).toHaveBeenCalledExactlyOnceWith("b");
  await waitFor(() => {
    expect(document.activeElement).toBe(trigger);
  });
  expect(trigger.getAttribute("aria-controls")).toBeNull();
});

test("a date error is read with the button through aria-describedby, not aria-invalid", async () => {
  await renderWithI18n(
    <DateField id="day" label="Fecha" value="" onChange={() => undefined} error="Fecha inválida" />,
  );
  const trigger = screen.getByRole("button", { name: /Fecha/ });
  expect(trigger.hasAttribute("aria-invalid")).toBe(false);
  expect(trigger.getAttribute("aria-describedby")).toBe("day-error");
  expect(document.getElementById("day-error")?.textContent).toBe("Fecha inválida");
});
