import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestPost } from "./upload";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

/** 최소한의 JPEG base64 (형식 검증만 통과하면 됨) */
const JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";

describe("images/upload", () => {
  const mockPut = mock(() => Promise.resolve({}));
  const env = {
    JWT_SECRET: "test-secret",
    BUCKET: { put: mockPut },
  };

  const user = { sub: "1", email: "test@example.com", name: "tester" };

  beforeEach(() => {
    mockPut.mockClear();
    (getSession as any).mockClear();
  });

  const post = (body: unknown) =>
    new Request("http://localhost/api/images/upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, mimeType: "image/jpeg", recorded_date: "2026-12-12" }),
      env,
    } as any);

    expect(response.status).toBe(401);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test("should return 503 when the R2 bucket is not configured", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, mimeType: "image/jpeg", recorded_date: "2026-12-12" }),
      env: { JWT_SECRET: "test-secret" },
    } as any);

    expect(response.status).toBe(503);
    const data = await response.json();
    expect(data.error).toBe("R2 bucket is not configured");
  });

  test("should return 400 when image data is missing", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ mimeType: "image/jpeg", recorded_date: "2026-12-12" }),
      env,
    } as any);

    expect(response.status).toBe(400);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test("should return 400 for an unsupported mime type", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, mimeType: "image/gif", recorded_date: "2026-12-12" }),
      env,
    } as any);

    expect(response.status).toBe(400);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test("should return 400 for an invalid recorded_date", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: JPEG_BASE64, mimeType: "image/jpeg", recorded_date: "../2026-12-12" }),
      env,
    } as any);

    expect(response.status).toBe(400);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test("should return 400 for invalid base64 data", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ imageBase64: "not base64!!", mimeType: "image/jpeg", recorded_date: "2026-12-12" }),
      env,
    } as any);

    expect(response.status).toBe(400);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test("should store the image under users/{userId}/{date}/{category}/", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        imageBase64: JPEG_BASE64,
        mimeType: "image/jpeg",
        recorded_date: "2026-12-12",
        category: "LUNCH",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.key).toMatch(
      /^users\/1\/2026-12-12\/lunch\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/,
    );

    expect(mockPut).toHaveBeenCalledTimes(1);
    const [key, bytes, options] = mockPut.mock.calls[0] as [string, Uint8Array, any];
    expect(key).toBe(data.key);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(options.httpMetadata.contentType).toBe("image/jpeg");
  });

  test("should strip a data URL prefix and fall back to the other folder", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        imageBase64: `data:image/jpeg;base64,${JPEG_BASE64}`,
        mimeType: "image/jpeg",
        recorded_date: "2026-12-12",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.key).toMatch(/^users\/1\/2026-12-12\/other\/.+\.jpg$/);
  });
});
