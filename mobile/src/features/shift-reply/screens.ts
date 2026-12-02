import "./routes.ts";
import { registerScreen } from "../../navigation/screen-registry.ts";
import { NoticeDetailScreen } from "./NoticeDetailScreen.tsx";
import { ShiftReplyScreen } from "./ShiftReplyScreen.tsx";

registerScreen("shiftReply", ShiftReplyScreen);
registerScreen("noticeDetail", NoticeDetailScreen);
