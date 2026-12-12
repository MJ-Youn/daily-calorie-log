import { getSession, Env } from '../auth/me';

/** 자주 먹는 메뉴로 노출할 최대 개수 */
const FREQUENT_LIMIT = 8;

/**
 * 사용자가 자주 기록한 메뉴를 빈도순으로 조회하는 API 엔드포인트입니다.
 * 같은 type/content/calories/protein/category 조합을 하나의 메뉴로 묶고,
 * 기록 횟수가 같으면 최근에 기록한 메뉴를 먼저 반환합니다.
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-12-12
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 자주 먹는 메뉴 목록 JSON
 */
export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    // 1. Verify User
    const user = await getSession(request, env);
    if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    try {
        // 2. 빈도순 조회 (동률이면 최근 기록 우선)
        const { results } = await env.DB.prepare(
            `SELECT type, content, calories, protein, category, COUNT(*) as use_count
             FROM activity_logs
             WHERE user_id = ?
             GROUP BY type, content, calories, protein, category
             ORDER BY use_count DESC, MAX(created_at) DESC
             LIMIT ${FREQUENT_LIMIT}`
        )
            .bind(user.sub)
            .all();

        return new Response(JSON.stringify({ items: results }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return new Response(JSON.stringify({ error: errorMessage }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
