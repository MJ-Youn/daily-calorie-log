import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestPost } from "./analyze";
import { getSession } from "./auth/me";

// Mock getSession
mock.module("./auth/me", () => ({
  getSession: mock(),
}));

const JPEG_BASE64 = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==";

const GEMINI_RESULT = {
  items: [{ type: "FOOD", name: "김치찌개", calories: 420, protein: 20, category: "LUNCH" }],
};

describe("analyze", () => {
  const env = {
    JWT_SECRET: "test-secret",
    GEMINI_API_KEY: "gemini-test-key",
  };

  const user = { sub: "1", email: "test@example.com", name: "tester" };

  beforeEach(() => {
    global.fetch = mock(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(GEMINI_RESULT) }] } }],
          }),
        ),
      ),
    );
    (getSession as any).mockClear();
  });

  const post = (body: unknown) =>
    new Request("http://localhost/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const geminiRequestBody = () => {
    const call = (global.fetch as any).mock.calls[0];
    return JSON.parse(call[1].body);
  };

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestPost({ request: post({ text: "사과" }), env } as any);
    expect(response.status).toBe(401);
  });

  test("should return 400 when neither text nor image is provided", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({ request: post({}), env } as any);

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe("Missing text or image input");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("should return 400 when text exceeds the 2,000 character limit", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({ request: post({ text: "a".repeat(2001) }), env } as any);
    expect(response.status).toBe(400);
  });

  test("should return 400 for an unsupported image mime type", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, imageMimeType: "image/gif" }),
      env,
    } as any);

    expect(response.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("should send text and inline image data to Gemini together", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        text: "점심: 김치찌개",
        imageBase64: `data:image/jpeg;base64,${JPEG_BASE64}`,
        imageMimeType: "image/jpeg",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(GEMINI_RESULT);

    const body = geminiRequestBody();
    expect(body.contents[0].parts[0].text).toBe("점심: 김치찌개");
    expect(body.contents[0].parts[1].inline_data).toEqual({
      mime_type: "image/jpeg",
      data: JPEG_BASE64,
    });
  });

  test("should use the photo instruction prompt when only an image is sent", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, imageMimeType: "image/webp" }),
      env,
    } as any);

    expect(response.status).toBe(200);

    const body = geminiRequestBody();
    expect(typeof body.contents[0].parts[0].text).toBe("string");
    expect(body.contents[0].parts[0].text.length).toBeGreaterThan(0);
    expect(body.contents[0].parts[1].inline_data.mime_type).toBe("image/webp");
    expect(body.contents[0].parts[1].inline_data.data).toBe(JPEG_BASE64);
  });
});
