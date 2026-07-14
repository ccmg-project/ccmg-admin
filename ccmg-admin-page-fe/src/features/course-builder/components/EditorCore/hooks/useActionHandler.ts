import type React from "react";
import {
  executeAction,
  type Action,
} from "../utils/actionExecutor";
import { useData } from "../contexts/DataContext";

export const useActionHandler = (
  actions: Action[] = [],
  mode: "edit" | "preview",
  onSelect?: () => void
) => {
  // lấy data từ context
  const userData = useData();

  const handleEvent = (e: React.SyntheticEvent, eventType: string) => {
    // logic cho chế độ edit
    if (mode === "edit") {
      e.preventDefault();
      e.stopPropagation(); // Ngăn nổi bọt

      // Nếu là click thì gọi hàm select để mở bảng setting
      if (eventType === "onClick" && onSelect) {
        onSelect();
      }
      return;
    }
    const safeActions = actions || [];
    const relevantActions = safeActions.filter((a) => a.event === eventType);
    relevantActions.forEach((action) => {
      executeAction(action, userData);
    });
  };
  return {
    onClick: (e: any) => handleEvent(e, "onClick"),
    onMouseEnter: (e: any) => handleEvent(e, "onHover"), // Antd/React dùng mouseEnter thay vì hover
    onMouseLeave: (e: any) => {
      if (mode === "edit") {
        e.preventDefault();
      }
    },
    onDoubleClick: (e: any) => handleEvent(e, "onDoubleClick"),
    style: { cursor: mode === "edit" ? "default" : "pointer" }, // Tự động chỉnh con trỏ chuột
  };
};
