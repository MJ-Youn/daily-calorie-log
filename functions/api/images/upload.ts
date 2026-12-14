import { getSession, Env } from '../auth/me';

/** 이미지 base64 최대 길이 (약 4MB 원본) */
const MAX_IMAGE_BASE64_LENGTH = 5_600_000;

/** 허용 MIME 타입과 R2 객체 확장자 매핑 */
const IMAGE_EXTENSIONS: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

/** 카테고리별 R2 폴더명 (허용 목록 외 값은 other로 저장) */
const CATEGORY_SLUGS: Record<string, string> = {
    BREAKFAST: 'breakfast',
    LUNCH: 'lunch',
    DINNER: 'dinner',
    SNACK: 'snack',
    MORNING_EXERCISE: 'morning_exercise',
    EVENING_EXERCISE: 'evening_exercise',
    OTHER: 'other',
};

/**
 * data URL 접두사(`data:image/jpeg;base64,`)를 제거합니다.
 *
 * @param value base64 문자열 또는 data URL
 * @returns 접두사가 제거된 base64 문자열
 */
const stripDataUrlPrefix = (value: string): string => {
    return value.replace(/^data:[^;,]*;base64,/i, '');
};

/**
 * base64 문자열을 바이트 배열로 디코딩합니다.
 *
 * @param value base64 문자열
 * @returns 디코딩된 바이트 배열 (형식이 잘못되면 null)
 */
const decodeBase64 = (value: string): Uint8Array | null => {
    if (value.length === 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        return null;
    }

    try {
        const binary = atob(value);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
};

/**
 * 음식 사진을 R2 버킷에 `users/{userId}/{recorded_date}/{category}/{uuid}.{ext}` 키로 업로드하는 API 엔드포인트입니다.
 * 경로에 사용자 ID와 날짜·카테고리를 폴더로 두어 R2 콘솔에서도 기록을 알아보기 쉽게 하고,
 * 키 접두사를 확인해 다른 사용자의 객체에 접근하지 못하도록 합니다.
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-12-12
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 저장된 객체 키 JSON
 */
export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    // 1. 세션 확인
    const user = await getSession(request, env);
    if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 2. R2 바인딩 확인
    if (!env.BUCKET) {
        return new Response(JSON.stringify({ error: 'R2 bucket is not configured' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 3. 입력값 검증
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const payload = (body ?? null) as Record<string, unknown> | null;
    const rawImage = payload?.imageBase64;
    const rawMimeType = payload?.mimeType;
    const rawRecordedDate = payload?.recorded_date;
    const rawCategory = payload?.category;

    if (typeof rawImage !== 'string' || rawImage.trim() === '') {
        return new Response(JSON.stringify({ error: 'Missing image data' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 기록 날짜: R2 폴더명으로 쓰이므로 YYYY-MM-DD만 허용합니다.
    if (typeof rawRecordedDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(rawRecordedDate)) {
        return new Response(JSON.stringify({ error: 'Invalid recorded_date format (YYYY-MM-DD required)' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const mimeType = typeof rawMimeType === 'string' ? rawMimeType.trim().toLowerCase() : '';
    const extension = IMAGE_EXTENSIONS[mimeType];
    if (!extension) {
        return new Response(
            JSON.stringify({ error: 'Unsupported image type: must be image/jpeg, image/png or image/webp' }),
            {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
            }
        );
    }

    const categorySlug = CATEGORY_SLUGS[typeof rawCategory === 'string' ? rawCategory.trim().toUpperCase() : ''] || 'other';

    const imageBase64 = stripDataUrlPrefix(rawImage.trim());
    if (imageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
        return new Response(JSON.stringify({ error: 'Image too large: maximum about 4MB' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const bytes = decodeBase64(imageBase64);
    if (!bytes) {
        return new Response(JSON.stringify({ error: 'Invalid image encoding' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    try {
        // 4. `users/{userId}/{recorded_date}/{category}/{uuid}.{ext}` 키로 R2에 저장
        const userId = String(user.sub);
        if (userId.includes('/') || userId.includes('..')) {
            return new Response(JSON.stringify({ error: 'Invalid user' }), {
                status: 403,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        const key = `users/${userId}/${rawRecordedDate}/${categorySlug}/${crypto.randomUUID()}.${extension}`;

        await env.BUCKET.put(key, bytes, {
            httpMetadata: { contentType: mimeType },
        });

        return new Response(JSON.stringify({ key }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error: unknown) {
        console.error('[images/upload] Unexpected error:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
