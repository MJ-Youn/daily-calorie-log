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
