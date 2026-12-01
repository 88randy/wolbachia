import type { Schemas } from "@wolbachia/api-client";
import { useTranslation } from "react-i18next";
import { useCourierNames } from "./use-directories";

export function CurrentTaskOwners({ tasks }: { tasks: readonly Schemas["Task"][] }) {
  const { t } = useTranslation();
  const nameOf = useCourierNames(tasks.flatMap((task) => (task.courier ? [task.courier] : [])));
  return (
    <ul className="m-0 flex flex-col gap-2 pl-4">
      {tasks.map((task) => (
        <li key={task.id} className="break-words">
          {task.code} · {nameOf(task.courier)} ·{" "}
          {t(task.is_completed ? "scheduling.reassign.completed" : "scheduling.reassign.pending")}
        </li>
      ))}
    </ul>
  );
}
