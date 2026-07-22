import { isEditorRecord, type EditorRecord } from "../../types";

export type TableCellRecord = EditorRecord & {
  value?: string;
  image?: string | null;
  imageWidth?: string;
  layout?: string;
  rowSpan?: number;
  colSpan?: number;
  visible?: boolean;
  mobile?: EditorRecord;
};

export type TableCell = string | TableCellRecord;
export type TableRow = TableCell[];
export type TableData = TableRow[];

export type TableActiveCell = {
  row: number;
  col: number;
};

export type NormalizedTableCell = {
  value: string;
  image: string | null;
  imageWidth: string;
  layout: string;
  rowSpan: number;
  colSpan: number;
  visible: boolean;
};

export const isTableCellRecord = (cell: unknown): cell is TableCellRecord =>
  isEditorRecord(cell);

export const isTableData = (data: unknown): data is TableData =>
  Array.isArray(data) && data.every((row) => Array.isArray(row));

export const isTableActiveCell = (
  value: unknown,
): value is TableActiveCell => {
  if (!isEditorRecord(value)) return false;
  return typeof value.row === "number" && typeof value.col === "number";
};

export const createDefaultTableCell = (
  value = "New Cell",
): TableCellRecord => ({
  value,
  rowSpan: 1,
  colSpan: 1,
  visible: true,
});
