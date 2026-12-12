import { jwtVerify } from 'jose';

export interface Env {
    JWT_SECRET: string;
    DB: any;
    [key: string]: any;
}

/**
 * Cookie 헤더를 파싱합니다. 값에 포함된 '='가 잘리지 않도록
 * 첫 번째 '=' 위치를 기준으로 key/value를 분리합니다.
 *
 * @param cookieHeader Cookie 요청 헤더 값
 * @returns 쿠키 이름/값 맵
 */
export const parseCookies = (cookieHeader: string): Record<string, string> => {
    const cookies: Record<string, string> = {};

    for (const part of cookieHeader.split(';')) {
        const trimmed = part.trim();
        if (!trimmed) continue;

        const separatorIndex = trimmed.indexOf('=');
        if (separatorIndex <= 0) continue;

        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim();
        if (key) cookies[key] = value;
    }

    return cookies;
};

export interface UserPayload {
    sub: string;
    email: string;
    name: string;
    picture?: string;
    role?: string;
}

/**
 * 사용자 세션 정보를 확인하는 헬퍼 함수입니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {Request} request HTTP 요청 객체
 * @param {Env} env 환경 변수 객체
 * @returns {Promise<UserPayload | null>} 사용자 세션 정보 또는 null
 */
export async function getSession(request: Request, env: Env): Promise<UserPayload | null> {
    const cookieHeader = request.headers.get('Cookie');
    if (!cookieHeader) {
        return null;
    }

    const cookies = parseCookies(cookieHeader);
    const token = cookies['auth_token'];
    if (!token) {
        return null;
    }

    try {
        const secret = new TextEncoder().encode(env.JWT_SECRET);
        const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
        return payload as unknown as UserPayload;
    } catch {
        return null;
    }
}

/**
 * 현재 로그인한 사용자 정보를 반환하는 API 엔드포인트입니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 사용자 정보 JSON
 */
export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
    const { request, env } = context;
    const user = await getSession(request, env);

    return new Response(JSON.stringify({ user }), {
        headers: { 'Content-Type': 'application/json' },
    });
};
