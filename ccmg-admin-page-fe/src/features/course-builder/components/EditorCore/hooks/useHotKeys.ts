import { useEffect } from "react";
import { useEditor } from "@craftjs/core";
import { message } from "antd";

import { useClipboard } from "./useClipboard";
import type { EditorComponentProps, EditorRecord } from "../types";
import { isLastSection } from "../utils/editorCheck";

const getContentProps = (props: EditorComponentProps): EditorRecord => {
  if (!props.content) props.content = {};
  return props.content;
};

const useHotKeys = () => {
  const { selected, actions, query } = useEditor((state) => {
    return {
      selected: state.events.selected,
    };
  });

  // actions
  const { copy, cut, paste } = useClipboard();

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      // Kiểm tra xem user có đang focus vào input/textarea không
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;

      // kiểm tra bôi đen text không
      const hasTextSelection = () => {
        // bôi đen text trong input/textarea
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
          const inputElement = target as HTMLInputElement | HTMLTextAreaElement;

          return inputElement.selectionStart !== inputElement.selectionEnd;
        }

        // bôi đen text tĩnh
        const selection = window.getSelection();
        return selection && selection.toString().length > 0;
      };

      const firstSelectedId =
        selected.size > 0 ? selected.values().next().value : null;

      // 1. Xóa component
      if (e.key === "Delete" || e.key === "Backspace") {
        if (isTyping) {
          return;
        }

        if (firstSelectedId) {
          const node = query.node(firstSelectedId).get();
          // Check for background image (legacy or style)
          const hasBgImage =
            node.data.props.imageUrl ||
            node.data.props.style?.default?.backgroundImage;

          if (
            (node.data.name === "Section" ||
              node.data.displayName === "Section") &&
            hasBgImage
          ) {
            e.preventDefault();
            actions.setProp(firstSelectedId, (props: EditorComponentProps) => {
              props.imageUrl = "";
              if (props.style?.default) {
                props.style.default.backgroundImage = "";
              }
            });
            return;
          } else if (isLastSection(query, firstSelectedId)) {
            // kiểm tra xem có thể xóa section cuối cùng không
            message.error("Không thể xóa Section duy nhất còn lại!");
            e.preventDefault();
            return;
          } else if (
            // kiểm tra Shape có chứa ảnh không
            (node.data.name === "Shape" || node.data.displayName === "Shape") &&
            node.data.props.imageUrl
          ) {
            e.preventDefault();
            actions.setProp(firstSelectedId, (props: EditorComponentProps) => {
              props.imageUrl = "";
            });
            return;
          } else if (
            // kiểm tra Image có chứa ảnh không
            (node.data.name === "Image" || node.data.displayName === "Image") &&
            node.data.props.content?.src
          ) {
            e.preventDefault();
            actions.setProp(firstSelectedId, (props: EditorComponentProps) => {
              getContentProps(props).src = "";
            });
            return;
          } else if (
            // kiểm tra Video có chứa video không
            (node.data.name === "Video" || node.data.displayName === "Video") &&
            node.data.props.content?.url
          ) {
            e.preventDefault();
            actions.setProp(firstSelectedId, (props: EditorComponentProps) => {
              getContentProps(props).url = "";
            });
            return;
          } else {
            // xóa component
            e.preventDefault();
            selected.forEach((id) => actions.delete(id));
          }
        }
      }

      // 2. Undo / Redo / Copy / Paste
      const isCtrl = e.ctrlKey || e.metaKey;

      if (isCtrl) {
        switch (e.key.toLowerCase()) {
          case "z":
            e.preventDefault();
            if (query.history.canUndo()) {
              actions.history.undo();
            }
            break;

          case "y":
            e.preventDefault();
            if (query.history.canRedo()) {
              actions.history.redo();
            }
            break;

          case "c":
            // Ưu tiên 1: Nếu đang bôi đen text -> Return ngay để browser copy text
            if (hasTextSelection()) {
              return;
            }

            // Ưu tiên 2: Nếu không bôi đen text VÀ không đang gõ phím -> Copy Component
            if (!isTyping && selected.size > 0) {
              e.preventDefault();
              copy();
            }
            break;

          case "x":
            // Chỉ cut element nếu KHÔNG đang typing
            if (hasTextSelection()) {
              return; // Để browser cut text
            }

            if (!isTyping && selected.size > 0) {
              e.preventDefault();
              cut();
            }
            break;

          case "v":
            // Paste: Nếu đang focus vào input -> Để browser paste text
            if (isTyping) return;

            // Nếu không -> Paste Component
            e.preventDefault();
            if (firstSelectedId) {
              paste(firstSelectedId);
            }
            break;
        }
      }
    };

    // Gắn sự kiện vào window
    window.addEventListener("keydown", handleKeyDown);

    // Dọn dẹp sự kiện khi unmount
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selected, actions, query, copy, cut, paste]);
};

export const EditorEvents = () => {
  useHotKeys();
  return null;
};
