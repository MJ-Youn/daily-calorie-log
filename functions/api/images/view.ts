import { getSession, Env } from '../auth/me';

/**
 * 사진 키가 현재 사용자의 폴더에 속하는지, 경로 조작 문자가 없는지 검증합니다.
 *
 * @param key R2 객체 키
 * @param userId 현재 로그인한 사용자 ID
 * @returns 유효 여부
 */
const isSafeUserKey = (key: string, userId: string): boolean => {
    if (!key.startsWith(`users/${userId}/`)) return false;
    if (key.includes('..') || key.includes('//') || key.includes('\\')) return false;
    // 마지막 조각은 실제 파일명이어야 합니다.
    const segments = key.split('/');
    return segments.length === 5 && segments.every((segment) => segment.length > 0);
};

/**
 * 사용자의 사진 객체를 R2 버킷에서 조회하는 API 엔드포인트입니다.
 * `/api/images/view?key=users/{userId}/{date}/{category}/{uuid}.{ext}` 형식으로 요청하며,
 * 키 접두사와 경로 조작 문자를 확인해 다른 사용자의 사진에 접근하지 못하도록 합니다(IDOR·Path Traversal 방어).
 *
 * @author 윤명준 (MJ Yune)
 * @since 2026-12-12
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 이미지 바이너리 응답
 */
export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;

    // 1. 세션 확인
    const user = await getSession(request, env);
    if (!user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 2. 키 검증 (본인 폴더 + 경로 조작 문자 차단)
    const url = new URL(request.url);
    const key = url.searchParams.get('key') || '';

    if (!key) {
        return new Response(JSON.stringify({ error: 'Missing image key' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    if (!isSafeUserKey(key, String(user.sub))) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // 3. R2 바인딩 확인
    if (!env.BUCKET) {
        return new Response(JSON.stringify({ error: 'R2 bucket is not configured' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
        });
    }

    try {
        const object = await env.BUCKET.get(key);
        if (!object) {
            return new Response(JSON.stringify({ error: 'Image not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        const headers = new Headers();
        headers.set('Content-Type', object.httpMetadata?.contentType || 'application/octet-stream');
        headers.set('Cache-Control', 'private, max-age=86400');
        headers.set('X-Content-Type-Options', 'nosniff');
        if (typeof object.size === 'number') {
            headers.set('Content-Length', String(object.size));
        }

        return new Response(object.body, { headers });
    } catch (error: unknown) {
        console.error('[images/view] Unexpected error:', error);
        return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
};
