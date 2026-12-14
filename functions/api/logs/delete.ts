import { getSession } from '../auth/me';

interface Env {
    DB: any;
    BUCKET?: any;
}

/**
 * 특정 활동 로그를 삭제하는 API 엔드포인트입니다.
 * 요청된 로그 ID가 현재 사용자의 소유인지 확인 후 삭제를 처리하고,
 * 연결된 음식 사진(R2 객체)을 다른 로그가 더 이상 쓰지 않으면 함께 정리합니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 삭제 성공 여부 JSON
 */
export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    try {
        const user = await getSession(request, env);
        if (!user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
        }

        const { id } = await request.json();
        if (!id) {
            return new Response(JSON.stringify({ error: 'Missing log ID' }), { status: 400 });
        }

        const db = env.DB;

        // 삭제 전에 연결된 사진 키를 확보합니다.
        const existing = await db.prepare('SELECT image_key FROM activity_logs WHERE id = ? AND user_id = ?').bind(id, user.sub).first();
        if (!existing) {
            return new Response(JSON.stringify({ error: 'Log not found or unauthorized' }), { status: 404 });
        }

        // Ensure the log belongs to the user
        const result = await db.prepare('DELETE FROM activity_logs WHERE id = ? AND user_id = ?').bind(id, user.sub).run();

        if (!(result.success && result.meta.changes > 0)) {
            return new Response(JSON.stringify({ error: 'Log not found or unauthorized' }), { status: 404 });
        }

        // 같은 사진을 쓰는 다른 로그가 남아 있지 않으면 R2 객체도 정리합니다.
        const imageKey = typeof existing.image_key === 'string' ? existing.image_key : null;
        if (imageKey && env.BUCKET) {
            try {
                const remaining = await db.prepare('SELECT COUNT(*) AS count FROM activity_logs WHERE image_key = ?').bind(imageKey).first();
                if (Number(remaining?.count ?? 0) === 0) {
                    await env.BUCKET.delete(imageKey);
                }
            } catch (cleanupError) {
                // 기록 삭제 자체는 성공했으므로 사진 정리 실패는 로그만 남깁니다.
                console.error('[logs/delete] Failed to clean up R2 object:', cleanupError);
            }
        }

        return new Response(JSON.stringify({ success: true }));
    } catch (error: unknown) {
        console.error('[logs/delete] Unexpected error:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
