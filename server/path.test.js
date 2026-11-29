'use strict';

const assert = require('assert');
const { PATH_KEYS, parsePathKey, normalizeGuide } = require('./path');

const stage = (index) => ({
  title: `Etapa ${index}`,
  explanation: `Explicación ${index}`,
  practice: ['Practica A', 'Practica B'],
  sign: 'Estás más en calma'
});
const stages = (count) => Array.from({ length: count }, (_, index) => stage(index + 1));
const valid = (overrides) => JSON.stringify(Object.assign({
  title: 'El camino',
  intro: 'Un camino largo.',
  stages: stages(6),
  teacherNote: 'Busca un maestro cualificado.',
  safetyNote: 'Detente si sientes mareo.'
}, overrides));

// Path keys: only the known ones are accepted.
assert.deepStrictEqual(PATH_KEYS, ['buddhism', 'kriya']);
assert.strictEqual(parsePathKey('buddhism'), 'buddhism');
assert.strictEqual(parsePathKey('kriya'), 'kriya');
assert.strictEqual(parsePathKey('evil'), null);
assert.strictEqual(parsePathKey(undefined), null);
assert.strictEqual(parsePathKey(['kriya']), null);

// Normalization: valid payload.
const guide = normalizeGuide(valid(), 'kriya');
assert.strictEqual(guide.path, 'Kriya Yoga');
assert.strictEqual(guide.pathKey, 'kriya');
assert.strictEqual(guide.stages.length, 6);
assert.deepStrictEqual(guide.stages[0].practice, ['Practica A', 'Practica B']);
assert.strictEqual(guide.teacherNote, 'Busca un maestro cualificado.');

// The path comes from the request, never from the model.
assert.strictEqual(normalizeGuide(valid({ path: 'Kriya Yoga' }), 'buddhism').path, 'Buddhism');
assert.strictEqual(normalizeGuide(valid(), 'evil').pathKey, 'buddhism');

// Model text wrapped in prose and fences is still parsed.
assert.strictEqual(normalizeGuide(`Aquí:\n\`\`\`json\n${valid()}\n\`\`\``, 'buddhism').title, 'El camino');

// Stages: capped at ten, invalid stages dropped, practice capped at five.
assert.strictEqual(normalizeGuide(valid({ stages: stages(14) }), 'buddhism').stages.length, 10);
const mixed = stages(5).concat([{ title: '', explanation: 'sin título' }, null, 'texto']);
assert.strictEqual(normalizeGuide(valid({ stages: mixed }), 'buddhism').stages.length, 5);
const manyActions = stages(5);
manyActions[0].practice = ['1', '2', '3', '4', '5', '6', '7'];
assert.strictEqual(normalizeGuide(valid({ stages: manyActions }), 'buddhism').stages[0].practice.length, 5);

// A stage without practice or sign is still valid.
const bare = stages(5).map((item) => ({ title: item.title, explanation: item.explanation }));
const bareGuide = normalizeGuide(valid({ stages: bare }), 'buddhism');
assert.deepStrictEqual(bareGuide.stages[0].practice, []);
assert.strictEqual(bareGuide.stages[0].sign, '');

// Default title when the model omits it.
assert.strictEqual(normalizeGuide(valid({ title: '' }), 'kriya').title, 'Camino hacia la iluminación: Kriya Yoga');

// Rejects broken JSON, too few stages and a non-array stages field.
assert.throws(() => normalizeGuide('not json', 'kriya'));
assert.throws(() => normalizeGuide(valid({ stages: stages(4) }), 'kriya'));
assert.throws(() => normalizeGuide(valid({ stages: [] }), 'kriya'));
assert.throws(() => normalizeGuide(valid({ stages: 'nope' }), 'kriya'));

console.log('path tests passed');
