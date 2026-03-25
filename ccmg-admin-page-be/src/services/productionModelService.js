import Question from '../models/Question.js';
import Essay from '../models/Essay.js';
import Dictionary from '../models/Dictionary.js';
import { getProductionConnection } from '../config/productionDatabase.js';

let ProductionQuestionModel = null;
let ProductionEssayModel = null;
let ProductionDictionaryModel = null;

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

export const getProductionDictionaryModel = () => {
    if (ProductionDictionaryModel) return ProductionDictionaryModel;
    const connection = getProductionConnection();
    ProductionDictionaryModel = connection.model('ProductionDictionary', Dictionary.schema, 'dictionaries');
    return ProductionDictionaryModel;
};

export default {
    getProductionQuestionModel,
    getProductionEssayModel,
    getProductionDictionaryModel,
};
