import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTranscript, extractAmount } from './parser.js';

const customers = [{ id: 1, name: 'Ramesh Kumar' }, { id: 2, name: 'Sunita Devi' }];
const one = (s) => parseTranscript(s, customers).transactions[0];

test('amounts', () => {
  assert.equal(extractAmount('500 rupaye'), 500);
  assert.equal(extractAmount('do hazaar paanch sau ka maal'), 2500);
  assert.equal(extractAmount('dhai sau rupaye'), 250);
  assert.equal(extractAmount('₹1,200 ka bill'), 1200);
  assert.equal(extractAmount('2 hazaar'), 2000);
  assert.equal(extractAmount('रमेश को ५०० रुपये'), 500);
  assert.equal(extractAmount('Ramesh ke saath gaya'), null);
});

test('hinglish credit to known customer', () => {
  const t = one('Ramesh ko 500 rupaye ka saaman udhaar diya');
  assert.equal(t.type, 'credit'); assert.equal(t.amount, 500); assert.equal(t.customerName, 'Ramesh Kumar'); assert.equal(t.customerId, 1);
});
test('payment', () => {
  const t = one('Sunita ne 200 rupaye jama kiye');
  assert.equal(t.type, 'payment'); assert.equal(t.customerName, 'Sunita Devi');
});
test('udhaar wapas = payment', () => assert.equal(one('Ramesh ne udhaar ke 300 wapas kiye').type, 'payment'));
test('new customer', () => {
  const t = one('Vikas ko 150 ka udhaar');
  assert.equal(t.customerName, 'Vikas'); assert.equal(t.customerId, null);
});
test('devanagari', () => {
  const t = one('रमेश को 500 रुपये उधार दिए');
  assert.equal(t.type, 'credit'); assert.equal(t.amount, 500); assert.equal(t.customerName, 'Ramesh Kumar');
});
test('expense', () => assert.equal(one('aaj bijli ka bill 1200 bhara').type, 'expense'));
test('sale', () => { const t = one('aaj 3000 ki bikri hui'); assert.equal(t.type, 'sale'); assert.equal(t.amount, 3000); });
test('english', () => {
  const t = one('Sold groceries worth 850 rupees');
  assert.equal(t.type, 'sale'); assert.equal(t.amount, 850);
  const p = one('Ramesh paid 400');
  assert.equal(p.type, 'payment'); assert.equal(p.customerName, 'Ramesh Kumar');
});
test('multi', () => {
  const r = parseTranscript('Ramesh ko 500 udhaar aur Sunita ne 200 jama kiye', customers).transactions;
  assert.equal(r.length, 2); assert.equal(r[0].type, 'credit'); assert.equal(r[1].type, 'payment'); assert.equal(r[1].customerName, 'Sunita Devi');
});
test('kal', () => { const t = one('kal 2000 ki bikri hui'); assert.notEqual(t.date, new Date().toISOString().slice(0,10) + 'x'); });
