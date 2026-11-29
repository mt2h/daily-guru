'use strict';

const assert = require('assert');
const { createTraditionRotator } = require('./practice');
const { STORY_TRADITIONS, normalizeStory } = require('./stories');

const valid = (overrides) => JSON.stringify(Object.assign({
  title: 'La semilla de mostaza',
  story: ['Una madre perdió a su hijo.', 'Fue a ver al Buda.', 'Comprendió que todos pierden a alguien.'],
  lesson: 'La pérdida es parte de la vida de todos.',
  reflection: '¿A quién puedes acompañar hoy?',
  source: 'Tradición budista'
}, overrides));

// Rotation over the story traditions: wraps around and starts from the date.
assert.deepStrictEqual(STORY_TRADITIONS, ['buddhism', 'hinduism', 'taoism', 'zen']);
assert.strictEqual(createTraditionRotator(new Date(2026, 0, 1), STORY_TRADITIONS)(), 'buddhism');
assert.strictEqual(createTraditionRotator(new Date(2026, 0, 3), STORY_TRADITIONS)(), 'taoism');
const next = createTraditionRotator(new Date(2026, 0, 3), STORY_TRADITIONS);
assert.deepStrictEqual([next(), next(), next(), next()], ['taoism', 'zen', 'buddhism', 'hinduism']);

// Normalization: valid payload.
const story = normalizeStory(valid(), 'hinduism');
assert.strictEqual(story.tradition, 'Hinduism');
assert.strictEqual(story.traditionKey, 'hinduism');
assert.strictEqual(story.story.length, 3);
assert.strictEqual(story.lesson, 'La pérdida es parte de la vida de todos.');

// Zen reuses the Buddhism artwork key but keeps its own label.
const zen = normalizeStory(valid(), 'zen');
assert.strictEqual(zen.tradition, 'Zen');
assert.strictEqual(zen.traditionKey, 'buddhism');

// Unknown tradition falls back to zen rather than echoing model input.
assert.strictEqual(normalizeStory(valid({ tradition: 'evil' }), 'evil').tradition, 'Zen');

// Model text wrapped in prose and fences is still parsed.
assert.strictEqual(normalizeStory(`Aquí:\n\`\`\`json\n${valid()}\n\`\`\``, 'taoism').title, 'La semilla de mostaza');

// Paragraphs: blanks dropped, capped at eight, defaults for missing text.
assert.strictEqual(normalizeStory(valid({ story: ['a', '', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }), 'zen').story.length, 8);
assert.strictEqual(normalizeStory(valid({ title: '' }), 'zen').title, 'Cuento con enseñanza');

// Rejects broken JSON, too few paragraphs and a non-array story.
assert.throws(() => normalizeStory('not json', 'zen'));
assert.throws(() => normalizeStory(valid({ story: ['solo uno'] }), 'zen'));
assert.throws(() => normalizeStory(valid({ story: 'texto suelto' }), 'zen'));

console.log('stories tests passed');
