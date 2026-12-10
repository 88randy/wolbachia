import { Section } from "../../components/kit/Section";
import { useMe } from "../../session/use-me";
import { canPublishTraining } from "./training-input";
import { TrainingPublish } from "./TrainingPublish";
import { TrainingVersions } from "./TrainingVersions";
import type { Training, TrainingScope } from "./training-query";

interface Props {
  scope: TrainingScope;
  course: Training;
  isFresh: boolean;
}

/** One course: its versions and, for who may publish, the publish action. */
export function TrainingCourseCard({ scope, course, isFresh }: Props) {
  const me = useMe();
  return (
    <Section title={course.name}>
      <TrainingVersions scope={scope} course={course} />
      {canPublishTraining(me) && (
        <TrainingPublish scope={scope} course={course} isFresh={isFresh} />
      )}
    </Section>
  );
}
