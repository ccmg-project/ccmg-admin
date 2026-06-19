import React from 'react';
import { Empty, Pagination, Flex } from 'antd';
import QuestionListItem from './QuestionListItem';
import type { QuestionListItemModel } from '../../hooks/useQuestionListState';

type QuestionListContentProps = {
  questions: QuestionListItemModel[];
  filteredCount: number;
  currentPage: number;
  pageSize: number;
  busyQuestionId?: string | null;
  onEdit: (question: QuestionListItemModel) => void;
  onDelete: (questionId: string) => void | Promise<void>;
  onPreview: (question: QuestionListItemModel) => void;
  onPageChange: (page: number) => void;
};

// Vùng nội dung danh sách sử dụng Ant Design Pagination
const QuestionListContent: React.FC<QuestionListContentProps> = ({
  questions,
  filteredCount,
  currentPage,
  pageSize,
  busyQuestionId,
  onEdit,
  onDelete,
  onPreview,
  onPageChange,
}) => (
  <>
    {questions.length === 0 && (
      <Flex justify="center" align="center" style={{ minHeight: 300 }}>
        <Empty description="Không tìm thấy câu hỏi nào" />
      </Flex>
    )}

    {questions.map((question, index) => {
      const questionId = String(question.id || '');
      return (
        <QuestionListItem
          key={questionId}
          index={(currentPage - 1) * pageSize + index}
          question={question}
          onEdit={onEdit}
          onDelete={onDelete}
          onPreview={onPreview}
          isBusy={busyQuestionId === questionId}
        />
      );
    })}

    {filteredCount > 0 && (
      <Flex justify="center" style={{ marginTop: 24, marginBottom: 24 }}>
        <Pagination
          current={currentPage}
          pageSize={pageSize}
          total={filteredCount}
          onChange={onPageChange}
          showSizeChanger={false}
          showTotal={(total) => `Tổng số ${total} câu hỏi`}
        />
      </Flex>
    )}
  </>
);

export default QuestionListContent;
