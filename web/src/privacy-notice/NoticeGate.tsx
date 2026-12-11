import { useMe } from "../session/use-me";
import { NoticeDialog } from "./NoticeDialog";

/** Blocks the whole shell until the current notice version is confirmed (`me.notice.acknowledged`). */
export function NoticeGate() {
  const notice = useMe().notice;
  return notice && !notice.acknowledged ? <NoticeDialog key={notice.version} /> : null;
}
