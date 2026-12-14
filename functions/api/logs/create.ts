import { getSession, Env } from '../auth/me';

type LogType = 'FOOD' | 'EXERCISE';

interface CreateLogRequest {
    type: LogType;
    content: string;
    calories: number;
    protein: number;
    recorded_date: string;
    category: string | null;
    image_key: string | null;
}

/**
 * 단건 로그 생성 입력값을 검증합니다.
 *
 * @param body Parsed request body
 * @param userId 현재 로그인한 사용자 ID (image_key 접두사 검증용)
 * @returns 검증된 데이터 또는 에러 메시지
 */
const validateCreateInput = (body: unknown, userId: string): { error: string } | { data: CreateLogRequest } => {
    if (!body || typeof body !== 'object') {
        return { error: 'Invalid body: must be an object' };
    }

    const { type, content, calories, protein, recorded_date, category, image_key } = body as Record<string, unknown>;

    // 1. type
    if (type !== 'FOOD' && type !== 'EXERCISE') {
        return { error: 'Invalid type: must be FOOD or EXERCISE' };
    }

    // 2. content
    if (typeof content !== 'string' || content.trim() === '') {
        return { error: 'Invalid content: must be a non-empty string' };
    }

    // 3. calories
    if (typeof calories !== 'number' || !Number.isFinite(calories)) {
        return { error: 'Invalid calories: must be a finite number' };
    }

    // 4. protein (optional, defaults to 0)
    if (protein !== undefined && protein !== null) {
        if (typeof protein !== 'number' || !Number.isFinite(protein) || protein < 0) {
            return { error: 'Invalid protein: must be a non-negative finite number' };
        }
    }

    // 5. recorded_date
    if (typeof recorded_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(recorded_date)) {
        return { error: 'Invalid recorded_date format (YYYY-MM-DD required)' };
    }

    // 6. category (optional, string or null / omitted for backward compatibility)
    if (category !== undefined && category !== null && typeof category !== 'string') {
        return { error: 'Invalid category: must be a string or null' };
    }

    // 7. image_key (optional, 본인 사진 키만 허용 / 경로 조작 차단)
    if (image_key !== undefined && image_key !== null) {
        if (
            typeof image_key !== 'string' ||
            !image_key.startsWith(`users/${userId}/`) ||
            image_key.includes('..') ||
            image_key.includes('//') ||
            image_key.includes('\\') ||
            image_key.length > 300
        ) {
            return { error: 'Invalid image_key: must belong to the current user' };
        }
    }

    return {
        data: {
            type,
            content: content.trim(),
            calories,
            protein: typeof protein === 'number' ? protein : 0,
            recorded_date,
            category: typeof category === 'string' && category.trim() !== '' ? category.trim() : null,
            image_key: typeof image_key === 'string' && image_key !== '' ? image_key : null,
        },
    };
};

/**
 * 활동 로그를 한 건 생성하는 API 엔드포인트입니다.
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 생성 결과 JSON
 */
export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    // 1. Verify User
    const user = await getSession(request, env);
    if (!user) return new Response('Unauthorized', { status: 401 });

    const userId = String(user.sub);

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
    const validationResult = validateCreateInput(body, userId);
    if ('error' in validationResult) {
        return new Response(JSON.stringify({ error: validationResult.error }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const { type, content, calories, protein, recorded_date, category, image_key } = validationResult.data;

    try {
        // 4. Insert into D1
        const result = await env.DB.prepare('INSERT INTO activity_logs (user_id, type, content, calories, protein, recorded_date, category, image_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(userId, type, content, calories, protein, recorded_date, category, image_key).run();

        return new Response(JSON.stringify({ success: true, id: result.meta.last_row_id }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error) {
        console.error('[logs/create] Unexpected error:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
