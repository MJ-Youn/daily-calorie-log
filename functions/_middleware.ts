import { jwtVerify } from 'jose';
import { parseCookies } from './lib/cookies';

interface Env {
    JWT_SECRET: string;
}

/**
 * Cookie 헤더를 파싱합니다. 값에 포함된 '='가 잘리지 않도록
 * 첫 번째 '=' 위치를 기준으로 key/value를 분리합니다.
 *
 * @param cookieHeader Cookie 요청 헤더 값
 * @returns 쿠키 이름/값 맵
 */
const parseCookies = (cookieHeader: string): Record<string, string> => {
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

const SECURITY_HEADERS: Record<string, string> = {
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const withSecurityHeaders = (response: Response): Response => {
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
        if (!headers.has(key)) {
            headers.set(key, value);
        }
    }
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
};

/**
 * 모든 요청을 가로채서 사람 인증 여부를 확인하는 미들웨어입니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-30
 */
export const onRequest = async (context: { request: Request; next: () => Promise<Response>; env: Env }) => {
    const { request, next, env } = context;
    const url = new URL(request.url);

    // 제외할 경로 목록
    // 1. /verify 페이지 자체
    // 2. /api/verify-turnstile (검증 API)
    // 3. 정적 파일 (assets, images, etc.) - Vite 빌드 결과물 경로 패턴
    // 4. /login (로그인 페이지는 접근 허용해도 됨, 혹은 로그인 전에도 막을지 결정. 여기선 일단 허용)
    // 5. /api/auth/* (로그인 API 등)
    if (
        url.pathname === '/verify' ||
        url.pathname.startsWith('/api/verify-turnstile') ||
        url.pathname.startsWith('/api/auth/') || // 로그인/회원가입 등은 검증 전에도 호출 가능해야 함
        url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/src/') || // Dev mode assets
        url.pathname.startsWith('/node_modules/') || // Dev mode assets
        url.pathname.startsWith('/@') || // Vite internals
        url.pathname.includes('.') // Files with extensions (css, js, png, etc.)
    ) {
        return withSecurityHeaders(await next());
    }

    // 쿠키 확인
    const cookieHeader = request.headers.get('Cookie') || '';
    const cookies = parseCookies(cookieHeader);
    const verificationToken = cookies['human_verified'];

    let isVerified = false;
    if (verificationToken) {
        try {
            const secret = new TextEncoder().encode(env.JWT_SECRET);
            const { payload } = await jwtVerify(verificationToken, secret, { algorithms: ['HS256'] });
            if (payload && payload.human_verified === true) {
                isVerified = true;
            }
        } catch (e) {
            console.error('Human verification token invalid:', e);
        }
    }

    if (!isVerified) {
        // API 요청인 경우 JSON 에러 반환 (리다이렉트 방지)
        if (url.pathname.startsWith('/api/')) {
            return withSecurityHeaders(
                new Response(
                    JSON.stringify({
                        error: 'Human verification required',
                        verificationUrl: '/verify',
                    }),
                    {
                        status: 403,
                        headers: { 'Content-Type': 'application/json' },
                    }
                )
            );
        }

        // 인증되지 않음 -> /verify로 리다이렉트
        // 원래 가려던 페이지 정보를 쿼리 파라미터로 전달
        // 단, 이미 /verify로 가는 중이면 무한 루프 방지 (위에서 체크함)
        const nextUrl = new URL(url.origin);
        nextUrl.pathname = '/verify';
        nextUrl.searchParams.set('next', url.pathname + url.search);

        return Response.redirect(nextUrl.toString(), 302);
    }

    // 인증됨 -> 통과
    return withSecurityHeaders(await next());
};
