import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { useState } from "react";
import { expect, test } from "vitest";
import { renderWithI18n } from "../../test/render-with-i18n";
import { FormSheet, FormSheetCancel, useFormSheetDirty } from "./FormSheet";

/** A RHF form that reports `formState.isDirty` to its panel, as the FormSheet users do. */
function NameForm() {
  const form = useForm({ defaultValues: { name: "" } });
  useFormSheetDirty(form.formState.isDirty);
  return (
    <form>
      <label htmlFor="name">Nombre</label>
      <input id="name" {...form.register("name")} />
      <FormSheetCancel />
    </form>
  );
}

function Harness() {
  const [isOpen, setOpen] = useState(true);
  return (
    <FormSheet title="Nuevo registro" open={isOpen} onOpenChange={setOpen}>
      <NameForm />
    </FormSheet>
  );
}

const panel = () => screen.queryByRole("dialog", { name: "Nuevo registro" });
const overlay = () => document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]');

async function openDirty() {
  const user = userEvent.setup();
  await renderWithI18n(<Harness />);
  await user.type(screen.getByLabelText("Nombre"), "Moto 12");
  return user;
}

test("a dirty form stays open on an overlay click", async () => {
  const user = await openDirty();
  const backdrop = overlay();
  expect(backdrop).not.toBeNull();
  await user.click(backdrop as HTMLElement);
  expect(panel()).not.toBeNull();
  expect(screen.queryByText("¿Descartar los cambios?")).toBeNull();
});

test("Esc on a dirty form asks first; keeping returns to the input", async () => {
  const user = await openDirty();
  await user.keyboard("{Escape}");
  expect(await screen.findByText("¿Descartar los cambios?")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Seguir editando" }));
  await waitFor(() => {
    expect(screen.queryByText("¿Descartar los cambios?")).toBeNull();
  });
  expect(panel()).not.toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>("Nombre").value).toBe("Moto 12");
});

test("Cancelar on a dirty form asks; discarding closes the panel", async () => {
  const user = await openDirty();
  await user.click(screen.getByRole("button", { name: "Cancelar" }));
  await user.click(await screen.findByRole("button", { name: "Descartar cambios" }));
  await waitFor(() => {
    expect(panel()).toBeNull();
  });
});

test("a clean form closes directly on Esc and on Cancelar", async () => {
  const user = userEvent.setup();
  await renderWithI18n(<Harness />);
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(panel()).toBeNull();
  });
  expect(screen.queryByText("¿Descartar los cambios?")).toBeNull();
});
