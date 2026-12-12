import { getSession, Env } from '../auth/me';

interface UpdateLogRequest {
    id: number;
    content: string;
    calories: number;
    protein: number;
    category: string | null;
}

/**
 * 로그 수정 입력값을 검증합니다.
 *
 * @param body Parsed request body
 * @returns 검증된 데이터 또는 에러 메시지
 */
const validateUpdateInput = (body: unknown): { error: string } | { data: UpdateLogRequest } => {
    if (!body || typeof body !== 'object') {
        return { error: 'Invalid body: must be an object' };
    }

    const { id, content, calories, protein, category } = body as Record<string, unknown>;

    // 1. id
    if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) {
        return { error: 'Invalid id: must be a positive integer' };
    }

    // 2. content
    if (typeof content !== 'string' || content.trim() === '') {
        return { error: 'Invalid content: must be a non-empty string' };
    }

    // 3. calories (운동 기록은 음수로 저장되는 기존 규칙을 그대로 따릅니다)
    if (typeof calories !== 'number' || !Number.isFinite(calories)) {
        return { error: 'Invalid calories: must be a finite number' };
    }

    // 4. protein (optional, defaults to 0)
    if (protein !== undefined && protein !== null) {
        if (typeof protein !== 'number' || !Number.isFinite(protein) || protein < 0) {
            return { error: 'Invalid protein: must be a non-negative finite number' };
        }
    }

    // 5. category (optional, string or null)
    if (category !== undefined && category !== null && typeof category !== 'string') {
        return { error: 'Invalid category: must be a string or null' };
    }

    return {
        data: {
            id,
            content: content.trim(),
            calories,
            protein: typeof protein === 'number' ? protein : 0,
            category: typeof category === 'string' && category.trim() !== '' ? category.trim() : null,
        },
    };
};

/**
 * 기존 활동 로그 한 건을 수정하는 API 엔드포인트입니다.
 * 요청된 로그 ID가 현재 사용자의 소유일 때만 수정합니다.
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-12-12
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 수정 결과 JSON
 */
export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    // 1. Verify User
    const user = await getSession(request, env);
    if (!user) return new Response('Unauthorized', { status: 401 });

    const userId = user.sub;

    // 2. Parse Body
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 3. Validation
    const validationResult = validateUpdateInput(body);
    if ('error' in validationResult) {
        return new Response(JSON.stringify({ error: validationResult.error }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const { id, content, calories, protein, category } = validationResult.data;

    try {
        // 4. Update D1 (user_id 조건으로 소유권 확인)
        const result = await env.DB.prepare('UPDATE activity_logs SET content = ?, calories = ?, protein = ?, category = ? WHERE id = ? AND user_id = ?')
            .bind(content, calories, protein, category, id, userId)
            .run();

        if (result.meta.changes > 0) {
            return new Response(JSON.stringify({ success: true }), {
                headers: { 'Content-Type': 'application/json' },
            });
        }

        return new Response(JSON.stringify({ error: 'Log not found or unauthorized' }), {
            status: 404,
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
