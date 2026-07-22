export type EditorDynamicValue = ReturnType<typeof JSON.parse>;
export type EditorRecord = Record<string, EditorDynamicValue>;
export type EditorComponentProps = EditorRecord & {
  content?: EditorRecord;
  layout?: EditorRecord;
  style?: {
    default?: EditorRecord;
    hover?: EditorRecord;
    active?: EditorRecord;
  };
};

export type EditorBoxValue = {
  top?: string | number;
  right?: string | number;
  bottom?: string | number;
  left?: string | number;
};

export type EditorRadiusValue = {
  tl?: string | number;
  tr?: string | number;
  br?: string | number;
  bl?: string | number;
};

export const isEditorRecord = (value: unknown): value is EditorRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const isEditorBoxValue = (value: unknown): value is EditorBoxValue =>
  isEditorRecord(value);

export const isEditorRadiusValue = (
  value: unknown,
): value is EditorRadiusValue => isEditorRecord(value);

export type EditorStyleValue = string | number | boolean | null | undefined;
export type EditorStyleRecord = Record<string, EditorStyleValue>;

export type CourseBuilderProjectPayload = EditorRecord;

export type CourseBuilderProject = EditorRecord & {
  id?: string;
  _id: string;
  name: string;
  subdomain?: string;
  status: "draft" | "published" | "archived";
  createdBy?: { _id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
};

export type CourseBuilderListResponse = {
  data?:
    | {
        data?: CourseBuilderProject[];
        items?: CourseBuilderProject[];
        pagination?: {
          totalItems?: number;
        };
        meta?: {
          totalItems?: number;
        };
        total?: number;
      }
    | CourseBuilderProject[];
};

export type ApiErrorLike = {
  response?: {
    data?: {
      message?: string;
    };
  };
  message?: string;
};

export type EditorQueryLike = {
  node: (id: string) => {
    get: () => {
      data?: {
        displayName?: string;
        name?: string;
        parent?: string | null;
        nodes?: string[];
      };
    };
  };
};
