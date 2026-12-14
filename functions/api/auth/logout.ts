export const onRequestPost = async (context: { request: Request }) => {
    const isProd = new URL(context.request.url).hostname !== 'localhost';
    return new Response('Logged out', {
        headers: {
            'Set-Cookie': `auth_token=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${isProd ? '; Secure' : ''}`,
        },
    });
};
