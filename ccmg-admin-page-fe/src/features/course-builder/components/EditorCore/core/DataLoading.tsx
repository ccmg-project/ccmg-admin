import { useEditor } from "@craftjs/core";
import { useEffect, useRef } from "react";

export const DataLoading = ({ json }: { json?: string | null }) => {
  const { actions } = useEditor();
  const loadedRef = useRef(false);

  useEffect(() => {
    // check json data
    if (json && !loadedRef.current) {
      try {
        actions.deserialize(json);
        loadedRef.current = true; // Đánh dấu đã xong
      } catch (err) {
        console.error("Lỗi Deserialize:", err);
      }
    }
  }, [json, actions]);

  return null;
};
