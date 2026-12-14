import { getSession, Env } from '../auth/me';

/**
 * 특정 날짜의 활동 로그 목록을 조회하는 API 엔드포인트입니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 로그 목록 JSON
 */
export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;
    const url = new URL(request.url);
    const date = url.searchParams.get('date'); // YYYY-MM-DD

    // 1. Verify User
    const user = await getSession(request, env);
    if (!user) {
        return new Response('Unauthorized', { status: 401 });
    }
    const userId = user.sub;

    try {
        let query = 'SELECT * FROM activity_logs WHERE user_id = ?';
        const params = [userId];

        if (date) {
            query += ' AND recorded_date = ?';
            params.push(date);
        }

        query += ' ORDER BY created_at DESC';

        const { results } = await env.DB.prepare(query)
            .bind(...params)
            .all();

        return new Response(JSON.stringify({ 
            logs: results
        }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error: unknown) {
        console.error('[logs/list] Unexpected error:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
