import { createContext, useContext, type MutableRefObject } from "react";

export type CursorContextType = {
  cursorPos: MutableRefObject<{ x: number; y: number }>;
};

export const CursorContext = createContext<CursorContextType | null>(null);

export const useCursor = () => {
  const context = useContext(CursorContext);
  if (!context) throw new Error("useCursor must be used within CursorProvider");
  return context;
};
