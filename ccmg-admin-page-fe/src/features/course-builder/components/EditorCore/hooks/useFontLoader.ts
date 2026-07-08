import { useEffect } from "react";

export const useFontLoader = (fontFamily: string | undefined) => {
  useEffect(() => {
    if (!fontFamily) return;

    // xử lĩ chuỗi đầu vào về đúng định dạng 
    let fontName = fontFamily.split(",")[0].trim();

    fontName = fontName.replace(/['"]/g, "");

    // danh sách font đã có sẵn
    const ignoreList = [
      "Arial",
      "System Default",
      "-apple-system",
      "BlinkMacSystemFont",
      "Segoe UI",
      "Roboto",
      "Helvetica Neue",
      "sans-serif",
      "serif",
      "monospace",
    ];

    if (fontName.startsWith("-") || ignoreList.includes(fontName)) {
      return;
    }

    // tạo url chuẩn google fonts
    const formattedFont = fontName.replace(/\s+/g, "+");

    // ID duy nhất cho thẻ link
    const linkId = `google-font-${formattedFont}`;

    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";

      const url = `https://fonts.googleapis.com/css2?family=${formattedFont}:wght@100;300;400;500;700;900&display=swap`;
      link.href = url;

      document.head.appendChild(link);
    }
  }, [fontFamily]);
};
