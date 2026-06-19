export type TopicCategory = 'CO_SO' | 'CHUYEN_MON';

export type Topic = {
  id: string;
  _id?: string;
  category?: string;
  topicName: string;
  description?: string;
};

export type TopicFormValues = {
  topicName: string;
  description: string;
};

export type Lesson = {
  id: string;
  _id?: string;
  lessonName: string;
  description?: string;
  content?: string;
  imageUrl?: string;
  order?: number;
};

export type LessonFormValues = {
  lessonName: string;
  description: string;
  content: string;
  imageUrl: string;
  order?: number;
};

export type DuplicateTopicResult = {
  exists?: boolean;
};
