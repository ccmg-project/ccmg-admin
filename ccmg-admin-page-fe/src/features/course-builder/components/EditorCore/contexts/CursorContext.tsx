import React, { createContext, useContext, useEffect, useRef } from "react";

// context lưu trữ vị trí chuột
const CursorContext = createContext<{
  cursorPos: React.MutableRefObject<{ x: number; y: number }>;
} | null>(null);

export const CursorProvider = ({ children }: { children: React.ReactNode }) => {
  // dùng useRef để không gây re-render toàn trang
  const cursorPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const updateCursorPosition = (event: MouseEvent | DragEvent) => {
      cursorPos.current = { x: event.clientX, y: event.clientY };
    };

    window.addEventListener("mousemove", updateCursorPosition, true);
    window.addEventListener("dragover", updateCursorPosition, true);
    window.addEventListener("drop", updateCursorPosition, true);

    return () => {
      window.removeEventListener("mousemove", updateCursorPosition, true);
      window.removeEventListener("dragover", updateCursorPosition, true);
      window.removeEventListener("drop", updateCursorPosition, true);
    };
  }, []);

  return (
    <CursorContext.Provider value={{ cursorPos }}>
      <div
        className="w-full h-full"
        onDragOver={(e) => {
          cursorPos.current = { x: e.clientX, y: e.clientY };
        }}
      >
        {children}
      </div>
    </CursorContext.Provider>
  );
};

export const useCursor = () => {
  const context = useContext(CursorContext);
  if (!context) throw new Error("useCursor must be used within CursorProvider");
  return context;
};
