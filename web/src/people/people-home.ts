import { unwrap } from "@wolbachia/api-client";
import type { AreaDef } from "../area-home/area-def";
import { total } from "../area-home/area-reads";

const TRAINING = ["training.read", "training.manage"] as const;
const EVALUATION = ["evaluation.read", "evaluation.create"] as const;

/**
 * People home (issue 450): courses and field evaluations. No list filters "expired training" or
 * "evaluation pending", so the figures are totals and there is no inbox yet.
 */
export const PEOPLE_HOME: AreaDef = {
  id: "people",
  titleKey: "evaluations.page.people",
  descriptionKey: "hub.people.description",
  stripKey: "hub.peopleHome.strip",
  stages: [
    {
      id: "trainings",
      permissions: TRAINING,
      labelKey: "evaluations.page.trainings",
      unitKey: "hub.peopleHome.unitCourses",
      link: { to: "/people/trainings" },
      value: total("trainings", ({ client, signal }) =>
        client
          .GET("/api/v1/trainings/", { params: { query: { page_size: 1 } }, signal })
          .then(unwrap),
      ),
    },
    {
      id: "evaluations",
      permissions: EVALUATION,
      labelKey: "evaluations.page.title",
      unitKey: "hub.peopleHome.unitEvaluations",
      link: { to: "/people/evaluations" },
      value: total("evaluations", ({ client, signal, center }) =>
        client
          .GET("/api/v1/evaluations/", {
            params: { query: { ...center, include_voided: "false", page_size: 1 } },
            signal,
          })
          .then(unwrap),
      ),
    },
  ],
  shortcuts: [
    {
      id: "trainings",
      permissions: TRAINING,
      labelKey: "evaluations.page.trainings",
      descriptionKey: "hub.people.trainings",
      link: { to: "/people/trainings" },
    },
    {
      id: "evaluations",
      permissions: EVALUATION,
      labelKey: "evaluations.page.title",
      descriptionKey: "hub.people.evaluations",
      link: { to: "/people/evaluations" },
    },
  ],
};
