// SPDX-License-Identifier: AGPL-3.0-only
// Tradoor Terminal © 2026 rsalianto, https://github.com/tradoor-terminal/tradoor (terms: LICENSING.md)

/**
 * tradoor's fee on Lighter. Other exchanges give tradoor a share of the fee
 * they take anyway; Lighter has a fee of its own for the app a trade is made
 * through, on top of its own, and takes it only with leave from the account's
 * owner: a message their wallet signs, naming who the fee goes to, the most it
 * may be and until when. It takes none from a Standard account, so one is
 * moved to Plus, where Lighter has a fee too. All of it is said before the
 * wallet is asked (AccountsView), and shown in the ticket after.
 *
 * With no account to collect it (`PARTNER.lighter.account` 0) nothing here is
 * asked, signed or sent.
 */
import { lighterGet, lighterPost, lighterSend, type Tx } from './lighter';
import { PARTNER } from './partner';
import type { AccountRef, Network } from './protocol';

/** Leave given: the account the fee goes to, the most it may be in millionths of a trade's worth, and until when, ms. */
export type Leave = NonNullable<AccountRef['partner']>;
export type Partner = { account: number; fee: number };

/**
 * The account type a Standard one is moved to. Plus is open to any app, with
 * a fee of Lighter's beside tradoor's. Lighter also has types bound to one
 * app, with none of its own (seen on public trades, 2026-12-31), by
 * arrangement: once tradoor has one, it is named here, and what
 * AccountsView says of Lighter's fee goes.
 */
const TYPE = 'plus';
/** Asked for this long: ten years. */
const LEAVE_MS = 3_650 * 86_400_000;
/** One given before is asked for again when it has less than this left. */
const SOON_MS = 30 * 86_400_000;

/** Who collects the fee there, and how much of a trade it is; null where there is none: the test network has no such account. */
export const partnerOn = (network: Network, p: Partner = PARTNER.lighter): Partner | null => (network === 'mainnet' && p.account > 0 && p.fee > 0 ? p : null);

/** The fee as an order carries it: none without leave for this very partner, or once it has ended. */
export function feeOn(ref: Pick<AccountRef, 'network' | 'partner'>, now = Date.now(), p: Partner = PARTNER.lighter): { partner: number; fee: number } | undefined {
  const [to, leave] = [partnerOn(ref.network, p), ref.partner];
  return to && leave && leave.account === to.account && leave.until > now ? { partner: to.account, fee: Math.min(to.fee, leave.fee) } : undefined;
}

/** The leave to ask for. */
export const toAsk = (p: Partner, now = Date.now()): Leave => ({ account: p.account, fee: p.fee, until: now + LEAVE_MS });

/** Leave the account has given already, as Lighter lists it; null where there is none that will do. */
export async function given(network: Network, account: number, p: Partner, now = Date.now()): Promise<Leave | null> {
  const list = (await lighterGet(network, `/api/v1/account?by=index&value=${account}`).catch(() => null))?.accounts?.[0]?.approved_integrators ?? [];
  const row = list.find((x: Record<string, unknown>) => Number(x.account_index) === p.account);
  const until = Number(row?.approval_expiry);
  return row && until > now + SOON_MS && ['max_perps_taker_fee', 'max_perps_maker_fee'].every((k) => Number(row[k]) >= p.fee) ? { ...p, until } : null;
}

type Limits = { standard: boolean; maker: number; taker: number };

/** The account's type there, and Lighter's own fees on it, in millionths. */
export async function limitsOf(network: Network, account: number, auth: string): Promise<Limits> {
  const r = await lighterGet(network, `/api/v1/accountLimits?account_index=${account}`, auth);
  return { standard: /^(std|standard)$/.test(r.user_tier_name || r.user_tier), maker: Number(r.current_maker_fee_tick) || 0, taker: Number(r.current_taker_fee_tick) || 0 };
}

/** What to keep of an account whose trades carry the fee: the leave, and all it pays on a trade, Lighter's part and tradoor's. */
export const keptOf = (leave: Leave, l: Limits): Pick<AccountRef, 'partner' | 'fee'> => ({ partner: leave, fee: { maker: (l.maker + leave.fee) / 1e6, taker: (l.taker + leave.fee) / 1e6 } });

const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Asked until it answers something, so many times a second apart. */
async function until<T>(times: number, wait: number, ask: () => Promise<T | undefined>): Promise<T | undefined> {
  for (let i = 0; i < times; i++) {
    if (i) await rest(wait);
    const said = await ask().catch(() => undefined);
    if (said !== undefined) return said;
  }
  return undefined;
}

/**
 * The leave sent, and a Standard account moved to Plus: what to keep of the
 * account, or why not, in words. The leave goes first, so an account whose
 * leave is refused is left as it was; where Lighter wants the other order, it
 * says so and nothing was used up. `signed`: none where the leave was given before.
 */
export async function takeLeave(o: { network: Network; account: number; auth: string; leave: Leave; signed?: Tx; wait?: number }): Promise<string | Pick<AccountRef, 'partner' | 'fee'>> {
  const { network, account, auth, signed, wait = 1_000 } = o;
  let limits = await limitsOf(network, account, auth);
  const toPlus = async (): Promise<string | null> => {
    const no = await lighterPost(network, '/api/v1/changeAccountTier', { account_index: String(account), new_tier: TYPE, auth });
    if (no) return `Lighter did not move the account to Plus: ${no}`;
    const moved = await until(10, wait, async () => ((limits = await limitsOf(network, account, auth)).standard ? undefined : true));
    return moved ? null : 'Lighter has not moved the account to Plus yet: try connecting again in a minute';
  };
  if (signed) {
    let sent = await lighterSend(network, [signed]);
    if (sent.error && limits.standard && /standard account/i.test(sent.error)) {
      const no = await toPlus();
      if (no) return no;
      sent = await lighterSend(network, [signed]);
    }
    if (sent.error) return /maximum approved/i.test(sent.error) ? 'This Lighter account already allows four apps a fee, the most there may be: end one of them on Lighter first' : `Lighter did not take the leave for tradoor's fee: ${sent.error}`;
    // Taken is not yet done: how it went is told with the transaction.
    const went = await until(15, wait, async () => {
      const tx = await lighterGet(network, `/api/v1/tx?by=hash&value=${sent.hash}`);
      return Number(tx.status) >= 2 ? String(JSON.parse(tx.event_info || '{}').ae ?? '') : undefined;
    });
    if (went === undefined) return "Lighter has not said yet whether tradoor's fee is allowed: try connecting again in a minute";
    if (went) return `Lighter did not take the leave for tradoor's fee: ${went}`;
  }
  if (limits.standard) {
    const no = await toPlus();
    if (no) return no;
  }
  return keptOf(o.leave, limits);
}
