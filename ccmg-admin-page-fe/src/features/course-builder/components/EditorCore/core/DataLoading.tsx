import { useEffect, useRef } from "react";
import { useEditor } from "@craftjs/core";
import { message } from "antd";

import { EDITOR_METADATA_KEY } from "../../../constants/editorDesign";
import { isEditorRecord } from "../types";

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "JSON không hợp lệ";

export const DataLoading = ({ json }: { json?: string | null }) => {
  const { actions } = useEditor();
  const loadedRef = useRef(false);

  useEffect(() => {
    // check json data
    if (json && !loadedRef.current) {
      try {
        // Cố gắng parse JSON từ string sang object trước khi deserialize
        let parsedData: unknown =
          typeof json === "string" ? JSON.parse(json) : json;
        
        // Đề phòng trường hợp dữ liệu bị JSON.stringify 2 lần (thường gặp khi migrate)
        if (typeof parsedData === "string") {
          parsedData = JSON.parse(parsedData);
        }

        if (isEditorRecord(parsedData)) {
          delete parsedData[EDITOR_METADATA_KEY];
          actions.deserialize(parsedData);
        }
        
        loadedRef.current = true; // Đánh dấu đã xong
      } catch (err: unknown) {
        console.error("Lỗi Deserialize:", err);
        message.error("Lỗi tải dữ liệu thiết kế: " + getErrorMessage(err));
        loadedRef.current = true; // Đánh dấu lỗi để không loop
      }
    }
  }, [json, actions]);

  return null;
};
