import { describe, expect, it } from 'vitest';
import { generateQR } from 'qr-gen-studio';
import { parseQRData } from '../../src';
import type { QRInput } from 'qr-gen-studio';

// Generates each type, then parses the exact text the QR code holds and checks the fields come back.
const parsed = async (input: QRInput) => parseQRData((await generateQR(input)).encodedData);

describe('parseQRData round trips', () => {
  it('wifi with escaped characters', async () => {
    const p = await parsed({ type: 'wifi', data: { ssid: 'Off;ice', password: 'p:a;b12345', security: 'WPA', hidden: true } });
    expect(p).toMatchObject({ type: 'wifi', data: { ssid: 'Off;ice', password: 'p:a;b12345', security: 'WPA', hidden: true } });
    expect((await parsed({ type: 'wifi', data: { ssid: 'Open', security: 'nopass' } })).data).toEqual({ ssid: 'Open', security: 'nopass' });
    expect((await parsed({ type: 'wifi', data: { ssid: 'N', password: 'password123', security: 'WPA3' } })).data).toMatchObject({ security: 'WPA3' });
  });

  it('url, text, json', async () => {
    expect(await parsed({ type: 'url', data: 'https://example.com/a?b=1' })).toMatchObject({ type: 'url', data: 'https://example.com/a?b=1' });
    expect(await parsed({ type: 'text', data: 'Hello World' })).toMatchObject({ type: 'text', data: 'Hello World' });
    expect(await parsed({ type: 'json', data: { id: 101, name: 'V' } })).toMatchObject({ type: 'json', data: { id: 101, name: 'V' } });
    expect(parseQRData('[not json')).toMatchObject({ type: 'text' });
  });

  it('email, phone, sms, whatsapp', async () => {
    expect((await parsed({ type: 'email', data: { address: 'a@b.com', subject: 'Hi there', body: 'Body', cc: 'c@d.com' } })).data).toEqual({ address: 'a@b.com', cc: ['c@d.com'], subject: 'Hi there', body: 'Body' });
    expect(await parsed({ type: 'phone', data: { number: '+91 98765 43210' } })).toMatchObject({ type: 'phone', data: { number: '+919876543210' } });
    expect(await parsed({ type: 'sms', data: { number: '+919876543210', message: 'Hello!' } })).toMatchObject({ type: 'sms', data: { number: '+919876543210', message: 'Hello!' } });
    expect(await parsed({ type: 'whatsapp', data: { number: '919876543210', message: 'Hello from QR!' } })).toMatchObject({ type: 'whatsapp', data: { number: '919876543210', message: 'Hello from QR!' } });
  });

  it('vcard and mecard', async () => {
    const v = await parsed({ type: 'vcard', data: { firstName: 'V', lastName: 'K', organization: 'N', title: 'Dev', phone: '+919876543210', email: 'v@e.com', website: 'https://e.com', note: 'n' } });
    expect(v).toMatchObject({ type: 'vcard', data: { firstName: 'V', lastName: 'K', fullName: 'V K', organization: 'N', title: 'Dev', phone: '+919876543210', email: 'v@e.com', website: 'https://e.com', note: 'n' } });
    expect(await parsed({ type: 'mecard', data: { name: 'V K', phone: '+919876543210', email: 'v@e.com' } })).toMatchObject({ type: 'mecard', data: { name: 'V K', phone: '+919876543210', email: 'v@e.com' } });
  });

  it('location, google maps, upi', async () => {
    expect(await parsed({ type: 'location', data: { latitude: 11.0168, longitude: 76.9558 } })).toMatchObject({ type: 'location', data: { latitude: 11.0168, longitude: 76.9558 } });
    expect(await parsed({ type: 'google-maps', data: { latitude: 11.0168, longitude: 76.9558, label: 'Coimbatore' } })).toMatchObject({ type: 'location', data: { latitude: 11.0168, longitude: 76.9558, label: 'Coimbatore' } });
    expect(await parsed({ type: 'upi', data: { upiId: 'vasanth@okaxis', name: 'Vasanth Kumar', amount: '500.00', currency: 'INR', note: 'Product Payment' } })).toMatchObject({
      type: 'upi',
      data: { upiId: 'vasanth@okaxis', name: 'Vasanth Kumar', amount: '500.00', currency: 'INR', note: 'Product Payment' },
    });
  });

  it('calendar', async () => {
    const p = await parsed({ type: 'calendar', data: { title: 'Meet; x', start: '2027-01-15T10:00:00', end: '2027-01-15T11:00:00', location: 'Cbe', description: 'd', timezone: 'Asia/Kolkata' } });
    expect(p).toMatchObject({ type: 'calendar', data: { title: 'Meet; x', start: '2027-01-15T10:00:00', end: '2027-01-15T11:00:00', location: 'Cbe', description: 'd', timezone: 'Asia/Kolkata' } });
    expect((await parsed({ type: 'calendar', data: { title: 'U', start: '2027-01-15T10:00:00Z' } })).data).toMatchObject({ start: '2027-01-15T10:00:00Z' });
  });

  it('encrypted payloads are recognised and left for decryptQRPayload', async () => {
    const text = (await generateQR({ type: 'encrypted', data: { payload: 'secret', key: 'a-long-random-key' } })).encodedData;
    expect(parseQRData(text)).toMatchObject({ type: 'encrypted', data: { payload: text }, raw: text });
  });

  it('keeps raw untouched and never throws', () => {
    for (const s of ['', '  spaced  ', 'WIFI:', 'BEGIN:VCARD', 'mailto:', 'upi://pay?', '%E0%A4%A', 'geo:x']) expect(() => parseQRData(s)).not.toThrow();
    expect(parseQRData('  spaced  ').raw).toBe('  spaced  ');
  });
});
