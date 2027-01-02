// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

/**
 * tradoor's fee on Lighter: carried by no order without the owner's leave, and
 * the leave taken with Lighter's answers a test's own. What is asked of it is
 * recorded: a Standard account is moved to Plus only once its leave went
 * through, or where Lighter wants it first.
 */
import { assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { feeOn, given, partnerOn, takeLeave, toAsk } from './lighter-partner.ts';
import { PARTNER } from './partner.ts';
import { feeOf } from './protocol.ts';

const TO = { account: 900, fee: 100 };
const NOW = 1_798_700_000_000;
const leave = toAsk(TO, NOW);

Deno.test('an order carries the fee with leave for this very partner, until it ends, and never more than was allowed', () => {
  const on = (partner?: typeof leave, network: 'mainnet' | 'testnet' = 'mainnet', p = TO) => feeOn({ network, partner }, NOW, p);
  assertEquals(on(leave), { partner: 900, fee: 100 });
  assertEquals([on(undefined), on({ ...leave, account: 901 }), on({ ...leave, until: NOW }), on(leave, 'testnet'), on(leave, 'mainnet', { ...TO, account: 0 })], [undefined, undefined, undefined, undefined, undefined]);
  // Raised since, or lowered: the lesser of what is asked now and what was allowed.
  assertEquals([on(leave, 'mainnet', { ...TO, fee: 200 })?.fee, on(leave, 'mainnet', { ...TO, fee: 50 })?.fee], [100, 50]);
  assertEquals(Math.round((leave.until - NOW) / 86_400_000 / 365), 10);
});

Deno.test('the fee is one basis point, and with no account to collect it nothing is asked for', () => {
  assertEquals(PARTNER.lighter.fee, 100);
  assertEquals([partnerOn('mainnet', { account: 0, fee: 100 }), partnerOn('testnet', TO), partnerOn('mainnet', TO)], [null, null, TO]);
});

/** Lighter with answers of a test's: each path's in turn, the last of them again from then on. */
async function lighter<T>(answers: Record<string, unknown[]>, run: () => Promise<T>): Promise<{ got: T; asked: string[]; forms: URLSearchParams[] }> {
  const [asked, forms, was]: [string[], URLSearchParams[], typeof fetch] = [[], [], globalThis.fetch];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v1/', '');
    asked.push(path);
    if (init?.method === 'POST') forms.push(new URLSearchParams(String(init.body)));
    const list = answers[path] ?? [{ code: 404, message: `nothing at ${path}` }];
    return new Response(JSON.stringify(list.length > 1 ? list.shift() : list[0]));
  }) as typeof fetch;
  try {
    return { got: await run(), asked, forms };
  } finally {
    globalThis.fetch = was;
  }
}

const STANDARD = { code: 200, user_tier: 'std', user_tier_name: 'standard', current_maker_fee_tick: 0, current_taker_fee_tick: 0 };
const PLUS = { code: 200, user_tier: 'plus', user_tier_name: 'plus', current_maker_fee_tick: 40, current_taker_fee_tick: 100 };
const DONE = { code: 200, status: 3, event_info: '{"ae":""}' };
const TAKEN = { code: 200, tx_hash: 'ab' };
const signed = { txType: 45, txInfo: '{"Nonce":1}' };
const take = (answers: Record<string, unknown[]>, tx: typeof signed | undefined = signed) => lighter(answers, () => takeLeave({ network: 'mainnet', account: 7, auth: 'the pass', leave, signed: tx, wait: 0 }));

Deno.test('leave taken: the account goes to Plus after it, and is kept with all it pays on a trade', async () => {
  const { got, asked, forms } = await take({ accountLimits: [STANDARD, STANDARD, PLUS], sendTx: [TAKEN], tx: [{ code: 21500, message: 'transaction not found' }, { code: 200, status: 1 }, DONE], changeAccountTier: [{ code: 200 }] });
  assertEquals(got, { partner: leave, fee: { maker: 0.00014, taker: 0.0002 } });
  assertEquals(asked, ['accountLimits', 'sendTx', 'tx', 'tx', 'tx', 'changeAccountTier', 'accountLimits', 'accountLimits']);
  assertEquals([forms[0]!.get('tx_type'), Object.fromEntries(forms[1]!)], ['45', { account_index: '7', new_tier: 'plus', auth: 'the pass' }]);
  assertEquals(feeOf({ venue: 'lighter', ...(got as object) }).taker, 0.0002);
  assertEquals(feeOf({ venue: 'lighter' }), { maker: 0, taker: 0 });
});

Deno.test('an account on Plus or Advanced already stays as it is', async () => {
  const { got, asked } = await take({ accountLimits: [{ ...PLUS, user_tier: 'advanced', user_tier_name: 'advanced_3', current_maker_fee_tick: 36, current_taker_fee_tick: 252 }], sendTx: [TAKEN], tx: [DONE] });
  assertEquals([asked.includes('changeAccountTier'), (got as { fee: object }).fee], [false, { maker: 0.000136, taker: 0.000352 }]);
});

Deno.test('where Lighter wants Plus before the leave, the account is moved and the leave sent again', async () => {
  const { got, asked } = await take({ accountLimits: [STANDARD, PLUS], sendTx: [{ code: 21520, message: 'integrator fees cannot be charged to Standard accounts; upgrade or set integrator fees to zero' }, TAKEN], tx: [DONE], changeAccountTier: [{ code: 200 }] });
  assertEquals([typeof got, asked.filter((a) => a === 'sendTx').length, asked.filter((a) => a === 'changeAccountTier').length], ['object', 2, 1]);
});

Deno.test('leave refused, as it is sent or as it is carried out: said why, and the account left on Standard', async () => {
  for (const [answers, says] of [
    [{ sendTx: [{ code: 21145, message: 'account reached maximum approved integrators' }] }, /four apps/],
    [{ sendTx: [{ code: 21120, message: 'invalid signature' }] }, /did not take the leave.*invalid signature/],
    [{ sendTx: [TAKEN], tx: [{ ...DONE, event_info: '{"ae":"invalid approval expiry"}' }] }, /did not take the leave.*invalid approval expiry/],
    [{ sendTx: [TAKEN], tx: [{ code: 21500, message: 'transaction not found' }] }, /not said yet/],
  ] as [Record<string, unknown[]>, RegExp][]) {
    const { got, asked } = await take({ accountLimits: [STANDARD], ...answers });
    assertMatch(String(got), says);
    assertEquals(asked.includes('changeAccountTier'), false);
  }
  const stuck = await take({ accountLimits: [STANDARD], sendTx: [TAKEN], tx: [DONE], changeAccountTier: [{ code: 21400, message: 'too many sub accounts' }] });
  assertMatch(String(stuck.got), /did not move the account to Plus: too many sub accounts/);
});

Deno.test('leave given before is found again while it lasts and is enough; the wallet is then not asked twice', async () => {
  const row = { account_index: 900, max_perps_taker_fee: 100, max_perps_maker_fee: 100, approval_expiry: leave.until };
  const of = async (...rows: object[]) => (await lighter({ account: [{ code: 200, accounts: [{ approved_integrators: rows }] }] }, () => given('mainnet', 7, TO, NOW))).got;
  assertEquals(await of({ ...row, account_index: 5 }, row), leave);
  assertEquals([await of(), await of({ ...row, account_index: 5 }), await of({ ...row, max_perps_maker_fee: 99 }), await of({ ...row, approval_expiry: NOW + 86_400_000 })], [null, null, null, null]);
  assertEquals((await lighter({ account: [{ code: 200, accounts: [{}] }] }, () => given('mainnet', 7, TO, NOW))).got, null);
  const { got, asked } = await lighter({ accountLimits: [PLUS] }, () => takeLeave({ network: 'mainnet', account: 7, auth: 'p', leave, wait: 0 }));
  assertEquals([asked, (got as { partner: object }).partner], [['accountLimits'], leave]);
});
