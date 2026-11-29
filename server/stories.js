'use strict';

const { parseJsonObject, cleanText } = require('./text');

// Rotation order for the stories.
const STORY_TRADITIONS = ['buddhism', 'hinduism', 'taoism', 'zen'];

const STORY_TRADITION_LABELS = {
  buddhism: 'Buddhism',
  hinduism: 'Hinduism',
  taoism: 'Taoism',
  zen: 'Zen'
};

// Theme key that drives the card artwork (Zen reuses the Buddhism artwork).
const STORY_THEME_KEYS = {
  buddhism: 'buddhism',
  hinduism: 'hinduism',
  taoism: 'taoism',
  zen: 'buddhism'
};

const MIN_PARAGRAPHS = 2;
const MAX_PARAGRAPHS = 8;

function normalizeStory(rawText, tradition) {
  const raw = parseJsonObject(rawText);
  const story = Array.isArray(raw.story)
    ? raw.story.map((paragraph) => cleanText(paragraph, 900)).filter(Boolean).slice(0, MAX_PARAGRAPHS)
    : [];
  if (story.length < MIN_PARAGRAPHS) throw new Error('El guru no entregó un cuento válido');

  const known = Boolean(STORY_TRADITION_LABELS[tradition]);
  const key = known ? tradition : 'zen';
  return {
    mode: 'story',
    // The tradition always comes from the server rotation, never from the model.
    tradition: STORY_TRADITION_LABELS[key],
    traditionKey: STORY_THEME_KEYS[key],
    title: cleanText(raw.title, 160) || 'Cuento con enseñanza',
    story,
    lesson: cleanText(raw.lesson, 500),
    reflection: cleanText(raw.reflection, 400),
    source: cleanText(raw.source, 160)
  };
}

module.exports = {
  STORY_TRADITIONS,
  STORY_TRADITION_LABELS,
  normalizeStory
};
