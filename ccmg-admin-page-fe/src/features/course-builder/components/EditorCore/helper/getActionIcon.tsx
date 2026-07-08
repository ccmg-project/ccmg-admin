import {
  ExternalLink,
  MousePointer,
  Link,
  Zap,
  XCircle,
  PhoneForwarded,
  MessageCircle,
  Mail,
  Copy,
} from "lucide-react";
import type { ActionType } from "../utils/actionExecutor";

export const getActionIcon = (actionType: ActionType) => {
  switch (actionType) {
    case "navigate":
      return <ExternalLink size={14} />;
    case "scroll":
      return <MousePointer size={14} />;
    case "openModal":
      return <Link size={14} />;
    case "closeModal":
      return <XCircle size={14} />;
    case "call":
      return <PhoneForwarded size={14} />;
    case "zalo":
      return <MessageCircle size={14} />;
    case "email":
      return <Mail size={14} />;
    case "copy":
      return <Copy size={14} />;
    case "custom":
      return <Zap size={14} />;
    default:
      return <Link size={14} />;
  }
};
