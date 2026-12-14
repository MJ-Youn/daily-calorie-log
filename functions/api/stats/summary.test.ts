import { expect, test, describe, mock } from 'bun:test';
import { onRequestGet } from './summary';

mock.module('../auth/me', () => ({
    getSession: mock(async () => ({ sub: 'user-1', email: 'test@example.com', name: 'Tester' })),
}));

describe('stats/summary', () => {
    test('falls back to 7 days when range is invalid (e.g. NaN)', async () => {
        let boundArgs: unknown[] = [];
        const env = {
            JWT_SECRET: 'secret',
            DB: {
                prepare: () => ({
                    bind: (...args: unknown[]) => {
                        boundArgs = args;
                        return {
                            all: async () => ({ results: [] }),
                        };
                    },
                }),
            },
        };

        const req = new Request('http://localhost/api/stats/summary?range=invalid');
        const res = await onRequestGet({ request: req, env: env as any });
        expect(res.status).toBe(200);
        expect(boundArgs.length).toBe(3);
        expect(boundArgs[0]).toBe('user-1');
        // startStr and endStr should be valid YYYY-MM-DD strings (not NaN)
        expect(typeof boundArgs[1]).toBe('string');
        expect(boundArgs[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(boundArgs[2]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    test('uses 2000-01-01 as start date when range is ALL', async () => {
        let boundArgs: unknown[] = [];
        const env = {
            JWT_SECRET: 'secret',
            DB: {
                prepare: () => ({
                    bind: (...args: unknown[]) => {
                        boundArgs = args;
                        return {
                            all: async () => ({ results: [] }),
                        };
                    },
                }),
            },
        };

        const req = new Request('http://localhost/api/stats/summary?range=ALL');
        const res = await onRequestGet({ request: req, env: env as any });
        expect(res.status).toBe(200);
        expect(boundArgs[1]).toBe('2000-01-01');
    });
});
