import {
    addHours,
    castToNumber,
    formatAMPM,
    formatBytes,
    isTokenExpired,
    parseDateFieldFromJSONResponse,
    sanitizeEmail,
    updateDateWithNewTime,
    validateEmail,
} from '../index';
import db from '../../../db.json';

// Builds an unsigned JWT with the given expiry (seconds since epoch).
const makeToken = (exp: number) => {
    const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=+$/, '');
    return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: '1', exp })}.signature`;
};

describe('formatBytes', () => {
    it('returns "0 Bytes" for zero or invalid input', () => {
        expect(formatBytes(0)).toBe('0 Bytes');
        expect(formatBytes(NaN)).toBe('0 Bytes');
    });

    it('uses the right unit', () => {
        expect(formatBytes(500)).toBe('500 Bytes');
        expect(formatBytes(1024)).toBe('1 KB');
        expect(formatBytes(1536)).toBe('1.5 KB');
        expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
    });

    it('respects the decimals argument', () => {
        expect(formatBytes(1234567, 0)).toBe('1 MB');
        expect(formatBytes(1234567, 3)).toBe('1.177 MB');
    });
});

describe('formatAMPM', () => {
    it.each([
        [0, 0, '12:00 am'],
        [9, 5, '9:05 am'],
        [12, 0, '12:00 pm'],
        [15, 30, '3:30 pm'],
        [23, 59, '11:59 pm'],
    ])('%i:%i -> %s', (hours, minutes, expected) => {
        expect(formatAMPM(new Date(2026, 0, 15, hours, minutes))).toBe(expected);
    });
});

describe('addHours', () => {
    it('adds hours without changing the original date', () => {
        const start = new Date(2026, 0, 15, 10, 0);
        const result = addHours(start, 3);
        expect(result.getHours()).toBe(13);
        expect(start.getHours()).toBe(10);
    });

    it('rolls over to the next day', () => {
        const result = addHours(new Date(2026, 0, 15, 22, 0), 4);
        expect(result.getDate()).toBe(16);
        expect(result.getHours()).toBe(2);
    });
});

describe('updateDateWithNewTime', () => {
    it('keeps the day and takes the time from the second date', () => {
        const result = updateDateWithNewTime(new Date(2026, 5, 1, 8, 0), new Date(2000, 0, 1, 17, 45));
        expect(result.getFullYear()).toBe(2026);
        expect(result.getMonth()).toBe(5);
        expect(result.getDate()).toBe(1);
        expect(result.getHours()).toBe(17);
        expect(result.getMinutes()).toBe(45);
        expect(result.getSeconds()).toBe(0);
    });
});

describe('parseDateFieldFromJSONResponse', () => {
    it('turns the named field into Date objects', () => {
        const input: any = [{ id: 'a', dateTime: '2026-01-15T10:00:00.000Z' }];
        const [event] = parseDateFieldFromJSONResponse(input, 'dateTime');
        expect(event.dateTime).toBeInstanceOf(Date);
        expect(event.dateTime.toISOString()).toBe('2026-01-15T10:00:00.000Z');
    });
});

describe('castToNumber', () => {
    it('converts numeric text', () => {
        expect(castToNumber('12')).toBe(12);
        expect(castToNumber('')).toBe(0);
        expect(castToNumber('abc')).toBeNaN();
    });
});

describe('isTokenExpired', () => {
    const now = Math.floor(Date.now() / 1000);

    it('is false for a token that expires in the future', () => {
        expect(isTokenExpired(makeToken(now + 3600))).toBe(false);
    });

    it('is true for a token that already expired', () => {
        expect(isTokenExpired(makeToken(now - 60))).toBe(true);
    });
});

describe('sanitizeEmail', () => {
    it('trims spaces and lowercases', () => {
        expect(sanitizeEmail('  John.Doe@Example.COM ')).toBe('john.doe@example.com');
    });
});

describe('validateEmail', () => {
    it('accepts every user email in db.json', () => {
        for (const user of (db as any).users) {
            expect({ email: user.email, valid: validateEmail(user.email) }).toEqual({ email: user.email, valid: true });
        }
    });

    it.each([
        'luigi@carluccio.it',
        'john@silva.com.br',
        'first.last@example.com',
        'user-name@sub.domain.ca',
        'user+tag@gmail.com',
        '  Mixed.Case@Example.ORG  ',
    ])('accepts %s', (email) => {
        expect(validateEmail(email)).toBe(true);
    });

    it.each(['', 'plainaddress', 'no-at-sign.com', '@missing-user.com', 'user@', 'user@domain', 'user@domain.c', 'user@@domain.com', 'user name@domain.com', 'user@domain..com'])(
        'rejects "%s"',
        (email) => {
            expect(validateEmail(email)).toBe(false);
        }
    );

    it('answers quickly on long invalid input', () => {
        const start = Date.now();
        validateEmail('a'.repeat(5000));
        expect(Date.now() - start).toBeLessThan(200);
    });
});
