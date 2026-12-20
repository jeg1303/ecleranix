const test = require('node:test');
const assert = require('node:assert');
const { parseWorkItems } = require('../src/services/parser');

test('plain pasted lines become numbered work points', () => {
  const items = parseWorkItems({ work_text: 'Tested login flow\nFixed dashboard bug\n' });
  assert.deepStrictEqual(items, [
    { type: 'numbered', text: 'Tested login flow' },
    { type: 'numbered', text: 'Fixed dashboard bug' },
  ]);
});

test('hash lines become project headings, star/dash lines become bullets', () => {
  const items = parseWorkItems({ work_text: '# ACE (AllCollegeEvent)\nBuilt the events page\n- quick note' });
  assert.deepStrictEqual(items[0], { type: 'heading', text: 'ACE (AllCollegeEvent)' });
  assert.strictEqual(items[1].type, 'numbered');
  assert.deepStrictEqual(items[2], { type: 'bullet', text: 'quick note' });
});

test('leading list numbers are stripped from pasted numbered lines', () => {
  const items = parseWorkItems({ work_text: '1. Reviewed code\n2) Deployed build' });
  assert.deepStrictEqual(items, [
    { type: 'numbered', text: 'Reviewed code' },
    { type: 'numbered', text: 'Deployed build' },
  ]);
});

test('WFH box lines become bullets appended after the main items', () => {
  const items = parseWorkItems({ work_text: 'Main task', wfh_text: 'Noted follow-ups\n- cleaned inbox' });
  assert.strictEqual(items.length, 3);
  assert.deepStrictEqual(items[1], { type: 'bullet', text: 'Noted follow-ups' });
  assert.deepStrictEqual(items[2], { type: 'bullet', text: 'cleaned inbox' });
});

test('empty input yields no items', () => {
  assert.deepStrictEqual(parseWorkItems({ work_text: '   \n', wfh_text: '' }), []);
});
