/**
 * Who a push may reach (Danylo, 11.12.2026: "чтобы отправлялись именно тому кому надо и чтобы не
 * админам не показывались админовские пуши"). Every push has one of four types, and the devices it
 * goes to are chosen here and nowhere else, from the devices as they are at the moment of sending:
 *
 * - `admin-summary`: the queue numbers. Only devices whose account is the owner's now, with Admin on.
 * - `personal`: the owner's message to one person (the owner included, as "Me"). Only that account's
 *   devices, with From TierYourLife on.
 * - `search-ready`: a list somebody asked for is made. Only the accounts that asked, with Lists you
 *   asked for on.
 * - `news`: the owner's message to everybody on Android, with From TierYourLife on, in one language or all.
 *
 * Nothing about the admin (its numbers, a way into it) is in any type but `admin-summary` and a
 * `personal` push the owner sends to themselves.
 */

import { devicesOf, devicesWith, type PushChannel, type StoredToken } from "./pushTokens";

export const PUSH_TYPES = ["admin-summary", "personal", "search-ready", "news"] as const;
export type PushType = (typeof PUSH_TYPES)[number];

export const CHANNEL_OF: Record<PushType, PushChannel> = {
  "admin-summary": "admin",
  personal: "news",
  news: "news",
  "search-ready": "askedFor",
};

export type PushAudience =
  | { type: "admin-summary"; ownerUids: readonly string[] }
  | { type: "personal"; uid: string }
  | { type: "search-ready"; uids: readonly string[] }
  | { type: "news"; lang: string | null };

/** `uk` takes `uk` and `uk-UA`; `pt-BR` takes only `pt-BR`. */
export function sameLanguage(deviceLang: string, asked: string): boolean {
  const device = deviceLang.toLowerCase();
  const wanted = asked.toLowerCase();
  return device === wanted || (!wanted.includes("-") && device.split("-")[0] === wanted);
}

/** The devices among [devices] this push may reach. */
export function addressees(audience: PushAudience, devices: readonly StoredToken[]): StoredToken[] {
  const on = devices.filter((device) => device.channels[CHANNEL_OF[audience.type]] === true);
  switch (audience.type) {
    case "admin-summary": {
      const owners = new Set(audience.ownerUids.filter((uid) => uid.length > 0));
      return on.filter((device) => owners.has(device.uid));
    }
    case "personal":
      return audience.uid.length > 0 ? on.filter((device) => device.uid === audience.uid) : [];
    case "search-ready": {
      const asked = new Set(audience.uids.filter((uid) => uid.length > 0));
      return on.filter((device) => asked.has(device.uid));
    }
    case "news":
      return on.filter((device) => audience.lang === null || sameLanguage(device.lang, audience.lang));
  }
}

/** The devices this push goes to now: read for the audience, then chosen by [addressees]. */
export async function devicesFor(audience: PushAudience): Promise<StoredToken[]> {
  switch (audience.type) {
    case "admin-summary":
      return addressees(audience, await devicesOf(audience.ownerUids.filter((uid) => uid.length > 0)));
    case "personal":
      return addressees(audience, audience.uid.length > 0 ? await devicesOf([audience.uid]) : []);
    case "search-ready":
      return addressees(audience, await devicesOf([...new Set(audience.uids)]));
    case "news":
      return addressees(audience, await devicesWith("news"));
  }
}
