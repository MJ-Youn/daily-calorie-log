export const onRequestGet = async (context) => {
    const { request, env } = context;
    const url = new URL(request.url);
    const client_id = env.GOOGLE_CLIENT_ID;
    const redirect_uri = env.GOOGLE_REDIRECT_URI || `${url.origin}/api/auth/callback`;

    // Scopes: info for profile, email
    const scope = 'https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email';

    // CSRF 방어: 추측 불가능한 state를 생성해 HttpOnly 쿠키에 저장하고,
    // 콜백에서 URL의 state와 비교합니다. (10분 유효)
    const state = crypto.randomUUID();
    const isProd = url.hostname !== 'localhost';
    const stateCookie = `oauth_state=${state}; HttpOnly; Path=/api/auth; Max-Age=600; SameSite=Lax${isProd ? '; Secure' : ''}`;

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${client_id}&redirect_uri=${encodeURIComponent(redirect_uri)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=online&prompt=select_account&state=${encodeURIComponent(state)}`;

    return new Response(null, {
        status: 302,
        headers: {
            'Location': authUrl,
            'Set-Cookie': stateCookie,
        },
    });
};
