import React, { useMemo } from "react";
import { DataContext } from "./dataContextState";
import type { EditorRecord } from "../types";

export const DataProvider = ({
  children,
  initialData = {},
}: {
  children: React.ReactNode;
  initialData?: EditorRecord;
}) => {
  // usememo để tránh render nhiều lần
  const value = useMemo(() => ({ data: initialData }), [initialData]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};
