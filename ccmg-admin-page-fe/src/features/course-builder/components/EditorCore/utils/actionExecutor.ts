import { message } from "antd";
import { parseText } from "./textParser";
import type { EditorRecord } from "../types";

export type ActionType =
  | "navigate"
  | "scroll"
  | "openModal"
  | "closeModal"
  | "call"
  | "zalo"
  | "copy"
  | "email"
  | "custom";
export type EventType = "onClick" | "onHover" | "onDoubleClick";

export interface Action {
  id: string;
  event: EventType;
  actionType: ActionType;
  target: string;
  label?: string;
  openInNewTab?: boolean;
  smoothScroll?: boolean;
  delay?: number;
}

export const executeAction = async (action: Action, data?: EditorRecord) => {
  const realTarget = parseText(action.target, data)?.trim();

  const run = async () => {
    if (action.actionType !== "closeModal" && !realTarget) {
      console.warn("Action target is empty after parsing");
      return;
    }

    switch (action.actionType) {
      // navigate to url
      case "navigate":
        if (action.openInNewTab) {
          window.open(realTarget, "_blank");
        } else {
          window.location.href = realTarget;
        }
        break;

      // scroll to section
      case "scroll":
        try {
          const element = document.querySelector(realTarget);
          if (element) {
            element.scrollIntoView({
              behavior: action.smoothScroll ? "smooth" : "auto",
              block: "start",
            });
          } else {
            console.warn(`Không tìm thấy phần tử: ${realTarget}`);
            message.warning(`Không tìm thấy section: ${realTarget}`);
          }
        } catch (e) {
          console.error("Lỗi scroll:", e);
        }
        break;

      // open modal
      case "openModal": {
        const modalId = realTarget.startsWith("#")
          ? realTarget.substring(1)
          : realTarget;
        const modalEvent = new CustomEvent("openModal", {
          detail: { modalId },
        });
        window.dispatchEvent(modalEvent);
        break;
      }

      // close modal
      case "closeModal": {
        const closeModalEvent = new CustomEvent("closeModal");
        window.dispatchEvent(closeModalEvent);
        break;
      }

      // call phone
      case "call": {
        if (!realTarget) return;
        const phoneNumber = realTarget.startsWith("tel:")
          ? realTarget
          : `tel:${realTarget}`;
        window.location.href = phoneNumber;
        break;
      }

      // send email
      case "email": {
        // lấy địa chỉ email (malto:abc@gmail.com)
        const emailTo = realTarget.replace("mailto:", "").trim();

        // check mobile / desktop
        const isMobile =
          /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
            navigator.userAgent
          );

        if (isMobile) {
          window.location.href = `mailto:${emailTo}`;
        } else {
          const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${emailTo}`;
          window.open(gmailUrl, "_blank");
        }
        break;
      }

      // call with zalo
      case "zalo":
        window.open(`https://zalo.me/${realTarget}`, "_blank");
        break;

      // copy text
      case "copy":
        try {
          await navigator.clipboard.writeText(realTarget);
          message.success("Đã sao chép: " + realTarget);
        } catch (err) {
          console.error("Copy failed", err);
          message.error("Không thể sao chép");
        }
        break;

      // custom event
      case "custom":
        try {
          // Nguy hiểm: Chỉ dùng nếu bạn tin tưởng người nhập code (Admin)
          // new Function giúp chạy string như code JS
           
          const func = new Function(realTarget);
          func();
        } catch (error) {
          console.error("Lỗi chạy custom script:", error);
          message.error("Lỗi kịch bản Custom JS");
        }
        break;
    }
  };

  // Xử lý Delay (nếu có)
  if (action.delay && action.delay > 0) {
    setTimeout(run, action.delay);
  } else {
    run();
  }
};
