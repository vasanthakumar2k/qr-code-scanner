/** Every kind of content `parseQRData` can recognise. Anything else is `text`. */
export type ParsedQRType =
  | 'url'
  | 'email'
  | 'phone'
  | 'sms'
  | 'whatsapp'
  | 'wifi'
  | 'vcard'
  | 'mecard'
  | 'location'
  | 'upi'
  | 'calendar'
  | 'encrypted'
  | 'json'
  | 'text';

export interface ParsedQR {
  /** What the text looks like. */
  type: ParsedQRType;
  /** The structured fields for the type (for example `{ ssid, password, security }` for `wifi`). A string for `text` and `url`, parsed JSON for `json`. */
  data: unknown;
  /** The exact text that was inside the QR code. */
  raw: string;
}

type Fields = Record<string, string | boolean | number | string[] | undefined>;

const clean = (o: Fields): Fields => {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === '') delete o[k];
  return o;
};

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Splits on an unescaped separator, so `a\;b;c` gives `['a\;b', 'c']`. */
function splitEscaped(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '\\' && i + 1 < s.length) {
      cur += ch + s[i + 1];
      i++;
    } else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const unescapeSlash = (s: string): string => s.replace(/\\(.)/g, '$1');

function query(q: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of q.split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const key = decode(i < 0 ? part : part.slice(0, i));
    out[key] = i < 0 ? '' : decode(part.slice(i + 1).replace(/\+/g, ' '));
  }
  return out;
}

function parseWifi(raw: string): Fields {
  const f: Fields = {};
  for (const part of splitEscaped(raw.slice(5), ';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const key = part.slice(0, i);
    const value = unescapeSlash(part.slice(i + 1));
    if (key === 'S') f.ssid = value;
    else if (key === 'P') f.password = value;
    else if (key === 'T') f.security = value === 'SAE' ? 'WPA3' : value === 'nopass' ? 'nopass' : value;
    else if (key === 'H') f.hidden = value === 'true';
  }
  return clean(f);
}

function unfold(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
}

const unescapeIcs = (s: string): string => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');

function parseVCard(raw: string): Fields {
  const f: Fields = {};
  const phones: string[] = [];
  const emails: string[] = [];
  for (const line of unfold(raw)) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const name = line.slice(0, i).split(';')[0]!.toUpperCase();
    const value = unescapeIcs(line.slice(i + 1));
    if (name === 'FN') f.fullName = value;
    else if (name === 'N') {
      const [last, first] = splitEscaped(line.slice(i + 1), ';');
      f.lastName = unescapeIcs(last ?? '');
      f.firstName = unescapeIcs(first ?? '');
    } else if (name === 'ORG') f.organization = value.replace(/;+$/, '');
    else if (name === 'TITLE') f.title = value;
    else if (name === 'TEL') phones.push(value);
    else if (name === 'EMAIL') emails.push(value);
    else if (name === 'URL') f.website = value;
    else if (name === 'NOTE') f.note = value;
    else if (name === 'ADR') f.address = splitEscaped(line.slice(i + 1), ';').slice(2).map(unescapeIcs).filter(Boolean).join(', ');
  }
  if (phones.length) f.phone = phones[0];
  if (emails.length) f.email = emails[0];
  if (phones.length > 1) f.phones = phones;
  if (emails.length > 1) f.emails = emails;
  return clean(f);
}

function parseMeCard(raw: string): Fields {
  const f: Fields = {};
  const map: Record<string, string> = { N: 'name', TEL: 'phone', EMAIL: 'email', URL: 'url', ADR: 'address', NOTE: 'note', NICKNAME: 'nickname', BDAY: 'birthday' };
  for (const part of splitEscaped(raw.slice(7), ';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const key = map[part.slice(0, i)];
    if (key && f[key] === undefined) f[key] = unescapeSlash(part.slice(i + 1));
  }
  return clean(f);
}

/** `20270115T100000Z` -> `2027-01-15T10:00:00Z`; date-only values give `2027-01-15`. */
function icsDate(v: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(v);
  if (!m) return v;
  return m[4] ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7]}` : `${m[1]}-${m[2]}-${m[3]}`;
}

function parseCalendar(raw: string): Fields {
  const f: Fields = {};
  let inEvent = false;
  for (const line of unfold(raw)) {
    if (line === 'BEGIN:VEVENT') inEvent = true;
    else if (line === 'END:VEVENT') break;
    if (!inEvent) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    const value = line.slice(i + 1);
    const tzid = params.find((p) => p.startsWith('TZID='))?.slice(5);
    if (name === 'SUMMARY') f.title = unescapeIcs(value);
    else if (name === 'DTSTART') {
      f.start = icsDate(value);
      if (tzid) f.timezone = tzid;
    } else if (name === 'DTEND') f.end = icsDate(value);
    else if (name === 'LOCATION') f.location = unescapeIcs(value);
    else if (name === 'DESCRIPTION') f.description = unescapeIcs(value);
  }
  return clean(f);
}

const num = (s: string | undefined): number | undefined => (s !== undefined && s !== '' && Number.isFinite(Number(s)) ? Number(s) : undefined);

function parseGeo(raw: string): Fields | null {
  const m = /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i.exec(raw);
  return m ? { latitude: Number(m[1]), longitude: Number(m[2]) } : null;
}

/**
 * Turns the text read from a QR code into a typed object. It understands everything this package can generate
 * (URL, email, phone, SMS, WhatsApp, Wi-Fi, vCard, MeCard, location, UPI, calendar, encrypted, JSON) and falls back to
 * `{ type: 'text' }`. It never throws and never changes `raw`.
 */
export function parseQRData(text: string): ParsedQR {
  const raw = text;
  const t = text.trim();
  const out = (type: ParsedQRType, data: unknown): ParsedQR => ({ type, data, raw });

  if (/^WIFI:/i.test(t)) return out('wifi', parseWifi(t));
  if (/^BEGIN:VCARD/i.test(t)) return out('vcard', parseVCard(t));
  if (/^MECARD:/i.test(t)) return out('mecard', parseMeCard(t));
  if (/^BEGIN:VCALENDAR/i.test(t)) return out('calendar', parseCalendar(t));
  if (/^QRENC1\./.test(t)) return out('encrypted', { payload: t });

  if (/^upi:\/\/pay\?/i.test(t)) {
    const q = query(t.slice(t.indexOf('?') + 1));
    return out('upi', clean({ upiId: q.pa, name: q.pn, amount: q.am, currency: q.cu, note: q.tn, merchantCode: q.mc, transactionRef: q.tr }));
  }
  if (/^mailto:/i.test(t)) {
    const rest = t.slice(7);
    const qi = rest.indexOf('?');
    const q = qi < 0 ? {} : query(rest.slice(qi + 1));
    const list = (s: string | undefined) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined);
    const address = list(decode(qi < 0 ? rest : rest.slice(0, qi))) ?? [];
    return out('email', clean({ address: address.length === 1 ? address[0] : address, cc: list(q.cc), bcc: list(q.bcc), subject: q.subject, body: q.body }));
  }
  if (/^tel:/i.test(t)) return out('phone', { number: decode(t.slice(4)) });
  if (/^sms(?:to)?:/i.test(t)) {
    const rest = t.replace(/^sms(?:to)?:/i, '');
    const qi = rest.indexOf('?');
    if (qi >= 0) return out('sms', clean({ number: decode(rest.slice(0, qi)), message: query(rest.slice(qi + 1)).body }));
    const colon = rest.indexOf(':'); // legacy SMSTO:number:message
    return out('sms', colon >= 0 ? clean({ number: rest.slice(0, colon), message: rest.slice(colon + 1) }) : { number: decode(rest) });
  }
  const geo = parseGeo(t);
  if (geo) return out('location', geo);

  const wa = /^https?:\/\/wa\.me\/(\d+)(?:\?(.*))?$/i.exec(t);
  if (wa) return out('whatsapp', clean({ number: wa[1], message: wa[2] ? query(wa[2]).text : undefined }));

  if (/^https?:\/\/\S+$/i.test(t)) {
    try {
      const u = new URL(t);
      const m = /^(?:q|query)$/;
      const q = [...u.searchParams.entries()].find(([k]) => m.test(k))?.[1];
      const c = q ? /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\((.*)\))?$/.exec(q) : null;
      if (c && /(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname.startsWith('/maps'))
        return out('location', clean({ latitude: num(c[1]), longitude: num(c[2]), label: c[3] }));
    } catch {
      /* not a valid URL object, still a url string */
    }
    return out('url', t);
  }

  if (/^[[{]/.test(t)) {
    try {
      return out('json', JSON.parse(t));
    } catch {
      /* plain text that starts with a bracket */
    }
  }
  return out('text', raw);
}
