import { createContext, useContext } from "react";
import type { EditorRecord } from "../types";

export interface DataContextType {
  data: EditorRecord;
}

export const DataContext = createContext<DataContextType | undefined>(undefined);

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData must be used within DataProvider");
  }
  return context.data;
};
