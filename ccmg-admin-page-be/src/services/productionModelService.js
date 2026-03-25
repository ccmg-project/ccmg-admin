import Question from '../models/Question.js';
import Essay from '../models/Essay.js';
import { getProductionConnection } from '../config/productionDatabase.js';

let ProductionQuestionModel = null;
let ProductionEssayModel = null;

export const getProductionQuestionModel = () => {
    if (ProductionQuestionModel) return ProductionQuestionModel;
    const connection = getProductionConnection();
    ProductionQuestionModel = connection.model('ProductionQuestion', Question.schema, 'questions');
    return ProductionQuestionModel;
};

export const getProductionEssayModel = () => {
    if (ProductionEssayModel) return ProductionEssayModel;
    const connection = getProductionConnection();
    ProductionEssayModel = connection.model('ProductionEssay', Essay.schema, 'essays');
    return ProductionEssayModel;
};

export default {
    getProductionQuestionModel,
    getProductionEssayModel,
};

