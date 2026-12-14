import { expect, test, describe } from 'bun:test';
import { parseCookies } from './cookies';

describe('parseCookies', () => {
    test('returns empty object for empty string', () => {
        expect(parseCookies('')).toEqual({});
    });

    test('parses multiple cookies and preserves "=" inside values', () => {
        const result = parseCookies('a=1; token=abc==; pref=dark');
        expect(result).toEqual({
            a: '1',
            token: 'abc==',
            pref: 'dark',
        });
    });

    test('ignores malformed parts without "=" or empty keys', () => {
        const result = parseCookies('invalid; =noname; valid=ok; ;');
        expect(result).toEqual({ valid: 'ok' });
    });
});
