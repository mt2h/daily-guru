'use strict';

const { parseJsonObject, cleanText } = require('./text');

// The two awakening paths the app can guide.
const PATH_KEYS = ['buddhism', 'kriya'];

const PATH_LABELS = {
  buddhism: 'Buddhism',
  kriya: 'Kriya Yoga'
};

const MIN_STAGES = 5;
const MAX_STAGES = 10;
const MAX_ACTIONS = 5;

// Returns a valid path key, or null when the browser sent anything else.
function parsePathKey(value) {
  return PATH_KEYS.includes(value) ? value : null;
}

function normalizeGuide(rawText, pathKey) {
  const raw = parseJsonObject(rawText);
  const stages = (Array.isArray(raw.stages) ? raw.stages : [])
    .map((stage) => {
      const item = stage && typeof stage === 'object' ? stage : {};
      return {
        title: cleanText(item.title, 160),
        explanation: cleanText(item.explanation, 900),
        practice: Array.isArray(item.practice)
          ? item.practice.map((step) => cleanText(step, 400)).filter(Boolean).slice(0, MAX_ACTIONS)
          : [],
        sign: cleanText(item.sign, 300)
      };
    })
    .filter((stage) => stage.title && stage.explanation)
    .slice(0, MAX_STAGES);
  if (stages.length < MIN_STAGES) throw new Error('El guru no entregó un camino válido');

  const known = Boolean(PATH_LABELS[pathKey]);
  const key = known ? pathKey : 'buddhism';
  return {
    mode: 'path',
    // The path always comes from the request, never from the model.
    path: PATH_LABELS[key],
    pathKey: key,
    title: cleanText(raw.title, 160) || `Camino hacia la iluminación: ${PATH_LABELS[key]}`,
    intro: cleanText(raw.intro, 900),
    stages,
    teacherNote: cleanText(raw.teacherNote, 500),
    safetyNote: cleanText(raw.safetyNote, 300)
  };
}

module.exports = {
  PATH_KEYS,
  PATH_LABELS,
  parsePathKey,
  normalizeGuide
};
