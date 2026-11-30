// Claude-powered transaction extraction. Used only when ANTHROPIC_API_KEY (or another
// Anthropic credential) is configured; otherwise the rule-based parser handles everything.
import Anthropic from '@anthropic-ai/sdk';
import { localDate } from './db.js';

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

let client = null;
export function aiEnabled() {
  if (process.env.DUKAAN_DISABLE_AI === '1') return false;
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
function getClient() {
  if (!client) client = new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['transactions'],
  properties: {
    transactions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'amount', 'customerName', 'description', 'daysAgo', 'confidence'],
        properties: {
          type: { type: 'string', enum: ['sale', 'expense', 'credit', 'payment'] },
          amount: { type: ['number', 'null'] },
          customerName: { type: ['string', 'null'] },
          description: { type: 'string' },
          daysAgo: { type: 'integer' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
  },
};

const SYSTEM = `You extract bookkeeping entries for a small Indian shop (kirana / general store) from what the shopkeeper said.
The text comes from speech recognition and may be Hindi (Devanagari), English, or Hinglish (Hindi in Roman script), with recognition mistakes.

Transaction types:
- sale: shop sold goods/services for cash or UPI (bikri, becha, sold, galla).
- expense: money the shop spent (kharcha, bill, kiraya, salary, stock purchase from supplier).
- credit: a customer took goods on credit / udhaar and still owes the shop ("Ramesh ko 500 ka saaman udhaar diya", "Sunita 200 ka le gayi, baad mein degi").
- payment: a customer paid back udhaar ("Ramesh ne 300 jama kiye", "udhaar wapas kiya", "paid back").

Rules:
- One utterance can contain several entries; return each separately.
- amount is in rupees as a number; convert Hindi number words ("dhai sau" = 250, "do hazaar" = 2000). null if not stated.
- customerName is required for credit and payment, null for sale/expense. Write names in Roman script with title case (रमेश -> Ramesh). If the name matches a known customer, use the known spelling exactly.
- description: short, in the shopkeeper's style (Hinglish is fine), naming the item or reason, e.g. "Chawal 5 kg", "Bijli ka bill".
- daysAgo: 0 for today; "kal"/yesterday = 1; "parso" = 2.
- confidence: low if amount or type is a guess.`;

export async function aiParse(text, customers) {
  const known = customers.map((c) => c.name).slice(0, 200).join(', ') || '(none yet)';
  const res = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Known customers: ${known}\n\nShopkeeper said: """${text}"""` }],
  });
  if (res.stop_reason === 'refusal') throw new Error('AI declined the request');
  const out = res.content.find((b) => b.type === 'text');
  if (!out) throw new Error('No AI output');
  const parsed = JSON.parse(out.text);
  const today = localDate();
  const byName = new Map(customers.map((c) => [c.name.toLowerCase(), c]));
  return {
    engine: 'ai',
    transactions: parsed.transactions.map((t) => {
      const needsCust = t.type === 'credit' || t.type === 'payment';
      const known = needsCust && t.customerName ? byName.get(t.customerName.toLowerCase()) : null;
      const d = new Date(today + 'T00:00:00');
      d.setDate(d.getDate() - Math.max(0, Math.min(30, t.daysAgo || 0)));
      return {
        type: t.type,
        amount: t.amount && t.amount > 0 ? Math.round(t.amount * 100) / 100 : null,
        customerName: needsCust ? known?.name || t.customerName : null,
        customerId: known?.id || null,
        description: t.description,
        date: localDate(d),
        confidence: t.confidence,
      };
    }),
  };
}
