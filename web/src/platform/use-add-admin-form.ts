import { unwrap } from "@wolbachia/api-client";
import { useState } from "react";
import { fieldCode } from "./platform-field-code";
import type { PlatformOrganizationDetail } from "./platform-queries";
import { usePlatformAction, usePlatformScope } from "./use-platform";

export interface AdminForm {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  delivery: "password" | "invite";
}

const EMPTY_ADMIN: AdminForm = {
  firstName: "",
  lastName: "",
  username: "",
  email: "",
  delivery: "password",
};

function isSubmittable(form: AdminForm) {
  return (
    form.firstName.trim() !== "" &&
    form.lastName.trim() !== "" &&
    /^[\w.@+-]{1,150}$/.test(form.username) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)
  );
}

function useAdminAction(organization: PlatformOrganizationDetail) {
  const { client } = usePlatformScope();
  return usePlatformAction({
    successKey: "platform.toast.adminAdded",
    run: async (value: AdminForm, signal) =>
      unwrap(
        await client.POST("/api/v1/platform/organizations/{slug}/admins/", {
          params: { path: { slug: organization.slug } },
          body: {
            admin_first_name: value.firstName.trim(),
            admin_last_name: value.lastName.trim(),
            admin_username: value.username.trim(),
            admin_email: value.email.trim(),
            admin_delivery: value.delivery,
          },
          signal,
        }),
      ),
  });
}

/** Values, validity and the one-time credentials of the "add admin" dialog. */
export function useAddAdminForm(organization: PlatformOrganizationDetail) {
  const [form, setForm] = useState<AdminForm>(EMPTY_ADMIN);
  const [created, setCreated] = useState<{ username: string; password: string | null } | null>(
    null,
  );
  const action = useAdminAction(organization);
  const reset = () => {
    setForm(EMPTY_ADMIN);
    setCreated(null);
    action.reset();
  };
  const set = (patch: Partial<AdminForm>) => {
    setForm((current) => ({ ...current, ...patch }));
  };
  const isTaken = fieldCode(action.error) === "username_taken";
  const canSubmit = isSubmittable(form);
  return { form, set, created, setCreated, action, reset, isTaken, canSubmit };
}
export type AddAdminForm = ReturnType<typeof useAddAdminForm>;
