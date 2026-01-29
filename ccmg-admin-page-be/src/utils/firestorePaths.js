import { getFirestore } from '../config/firebase.js';

const firestore = getFirestore();

const QUESTION_COLLECTION = 'listquestion';

const letterFromIndex = (index) => String.fromCharCode(65 + index);
const sanitizeId = (value) => value?.toString().trim();

export const buildQuestionDocumentPath = (courseId, payload) => {
  const sanitizedCourseId = sanitizeId(courseId);

  if (!sanitizedCourseId) {
    throw Object.assign(new Error('Thiếu courseId khi lưu câu hỏi.'), { status: 400 });
  }

  const courseDocRef = firestore.collection('courses').doc(sanitizedCourseId);
  const questionCollectionRef = courseDocRef.collection(QUESTION_COLLECTION);

  const sanitizedQuestionId = sanitizeId(payload.id);

  const docRef = sanitizedQuestionId
    ? questionCollectionRef.doc(sanitizedQuestionId)
    : questionCollectionRef.doc();

  const answersMap = payload.answers.reduce((accumulator, answer, index) => {
    const label = answer.label || letterFromIndex(index);
    accumulator[label] = answer.text;
    return accumulator;
  }, {});

  return {
    docRef,
    questionId: docRef.id,
    isUpdate: Boolean(sanitizedQuestionId),
    answersMap,
    correctIndex: payload.correctIndex ?? null,
  };
};

export const getQuestionDocumentRef = (courseId, questionId) => {
  const sanitizedCourseId = sanitizeId(courseId);
  const sanitizedQuestionId = sanitizeId(questionId);

  if (!sanitizedCourseId || !sanitizedQuestionId) {
    throw Object.assign(new Error('Thiếu courseId hoặc questionId khi thao tác câu hỏi.'), {
      status: 400,
    });
  }

  return firestore.collection('courses').doc(sanitizedCourseId).collection(QUESTION_COLLECTION).doc(sanitizedQuestionId);
};

export default {
  buildQuestionDocumentPath,
  getQuestionDocumentRef,
};
