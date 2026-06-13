export type QuestionOption = {
  id: string;
  text: string;
  isCorrect: boolean;
  label: string | null;
};

export type QuestionDraft = {
  id?: string;
  type?: string;
  content?: string;
  options?: QuestionOption[];
  group?: string;
  category?: string;
  topicNumber?: string | number;
  keywords?: string[];
  isVerified?: boolean;
  explanation?: string;
  explanationUrl?: string;
  [key: string]: unknown;
};
