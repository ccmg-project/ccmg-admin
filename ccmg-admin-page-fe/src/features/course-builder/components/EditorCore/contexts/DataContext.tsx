import React, { createContext, useContext, useMemo } from "react";

interface DataContextType {
  data: Record<string, any>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider = ({
  children,
  initialData = {},
}: {
  children: React.ReactNode;
  initialData?: Record<string, any>;
}) => {
  // usememo để tránh render nhiều lần
  const value = useMemo(() => ({ data: initialData }), [initialData]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error("useData must be used within DataProvider");
  }
  return context.data;
};
