import { SignJWT } from 'jose';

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

/**
 * Google OAuth 콜백을 처리하는 API 엔드포인트입니다.
 * 인증 코드를 토큰으로 교환하고 사용자 정보를 조회하여 세션을 생성합니다.
 * 
 * @author 윤명준 (MJ Yune)
 * @since 2026-01-28
 * @param {any} context Cloudflare Worker context
 * @returns {Promise<Response>} 대시보드 리다이렉트 또는 에러 응답
 */
export const onRequestGet = async (context: any) => {
    const { request, env } = context;
  const url = new URL(request.url);
  const code = url.searchParams.get("code");

  const isProd = url.hostname !== 'localhost';
  const clearStateCookie = `oauth_state=; HttpOnly; Path=/api/auth; Max-Age=0; SameSite=Lax${isProd ? '; Secure' : ''}`;

  // CSRF 방어: URL의 state와 로그인 시작 시 저장한 oauth_state 쿠키가 모두 존재하고 일치해야 합니다.
  const state = url.searchParams.get("state");
  const cookies = parseCookies(request.headers.get("Cookie") || "");
  const storedState = cookies["oauth_state"];

  if (!state || !storedState || state !== storedState) {
    return new Response("Invalid OAuth state", {
      status: 403,
      headers: {
        "Set-Cookie": clearStateCookie,
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  if (!code) {
    return new Response("Missing code", {
      status: 400,
      headers: { "Set-Cookie": clearStateCookie },
    });
  }

  const client_id = env.GOOGLE_CLIENT_ID;
  const client_secret = env.GOOGLE_CLIENT_SECRET;
  const redirect_uri = env.GOOGLE_REDIRECT_URI || `${url.origin}/api/auth/callback`;

  try {
    // 1. Exchange code for token
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id,
        client_secret,
        redirect_uri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenResponse.json();

    if (tokenData.error) {
      return new Response(JSON.stringify(tokenData), {
        status: 400,
        headers: { "Set-Cookie": clearStateCookie },
      });
    }

    // 2. Get User Info
    const userResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userData = await userResponse.json();

    // 3. Save/Update User in D1
    const { email, name, picture } = userData;
    
    // Check if user exists
    const existingUser = await env.DB.prepare("SELECT * FROM users WHERE email = ?").bind(email).first();
    let userId;
    let role = 'USER';

    if (!existingUser) {
        // Create new user
        // Grant admin role if matches specific username (simple hardcoded check for MVP)
        if (email === 'younmyungjun@gmail.com') {
             role = 'ADMIN';
        }
        
        const result = await env.DB.prepare(
            "INSERT INTO users (email, name, picture, role) VALUES (?, ?, ?, ?) RETURNING id"
        ).bind(email, name, picture, role).first();
        userId = result.id;
    } else {
        userId = existingUser.id;
        role = existingUser.role;
        // Optional: Update name/picture if changed
    }

    // 4. Create JWT Session
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const jwt = await new SignJWT({ sub: String(userId), email, role, name, picture })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d') // 7 days session
      .sign(secret);

    // 5. Set Cookie and Redirect
    // Secure cookie attributes should be set strict for production
    const cookieString = `auth_token=${jwt}; HttpOnly; Path=/; Max-Age=${7 * 24 * 60 * 60}; SameSite=Lax${isProd ? '; Secure' : ''}`;

    const headers = new Headers();
    headers.append("Location", "/dashboard"); // 로그인 후 대시보드로 이동
    headers.append("Set-Cookie", cookieString);
    // 사용한 state 쿠키는 즉시 만료시킵니다.
    headers.append("Set-Cookie", clearStateCookie);

    return new Response(null, {
      status: 302,
      headers,
    });

  } catch (error: unknown) {
    console.error('[auth/callback] OAuth callback failed:', error);
    return new Response("Authentication failed", {
      status: 500,
      headers: { "Set-Cookie": clearStateCookie },
    });
  }
};
