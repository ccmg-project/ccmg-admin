export type DesignType = "responsive" | "mobile-only" | "adaptive";

export type EditorDevice = "desktop" | "mobile";

export interface EditorDesignMode {
  designType: DesignType;
  initialDevice: EditorDevice;
  lockMobileDevice: boolean;
}

export interface CourseBuilderNavigationState {
  designType?: DesignType;
  projectName?: string;
}

export interface SerializedEditorMetadata {
  designType?: DesignType;
}
