import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestGet } from "./view";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

const OWN_KEY = "users/1/2026-12-12/lunch/8f0c1b7e-1111-2222-3333-444455556666.jpg";

describe("images/view", () => {
  const mockGet = mock(() => Promise.resolve(null as unknown));
  const env = {
    JWT_SECRET: "test-secret",
    BUCKET: { get: mockGet },
  };

  const user = { sub: "1", email: "test@example.com", name: "tester" };

  beforeEach(() => {
    mockGet.mockClear();
    (getSession as any).mockClear();
  });

  const get = (key?: string) =>
    new Request(`http://localhost/api/images/view${key === undefined ? "" : `?key=${encodeURIComponent(key)}`}`);

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestGet({ request: get(OWN_KEY), env } as any);
    expect(response.status).toBe(401);
  });

  test("should return 400 without a key", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestGet({ request: get(), env } as any);
    expect(response.status).toBe(400);
  });

  test("should return 403 for another user's key (IDOR)", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestGet({
      request: get("users/2/2026-12-12/lunch/8f0c1b7e.jpg"),
      env,
    } as any);

    expect(response.status).toBe(403);
    expect(mockGet).not.toHaveBeenCalled();
  });

  test("should return 403 for path traversal attempts", async () => {
    (getSession as any).mockResolvedValue(user);

    const traversalKeys = [
      "users/1/../2/2026-12-12/lunch/8f0c1b7e.jpg",
      "users/1/2026-12-12//lunch/8f0c1b7e.jpg",
      "users/1/2026-12-12/lunch/../../secret.jpg",
    ];

    for (const key of traversalKeys) {
      const response = await onRequestGet({ request: get(key), env } as any);
      expect(response.status).toBe(403);
    }

    expect(mockGet).not.toHaveBeenCalled();
  });

  test("should return 503 when the R2 bucket is not configured", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestGet({ request: get(OWN_KEY), env: { JWT_SECRET: "test-secret" } } as any);
    expect(response.status).toBe(503);
  });

  test("should return 404 when the object does not exist", async () => {
    (getSession as any).mockResolvedValue(user);
    mockGet.mockImplementation(() => Promise.resolve(null));

    const response = await onRequestGet({ request: get(OWN_KEY), env } as any);
    expect(response.status).toBe(404);
  });

  test("should serve the object with private cache headers", async () => {
    (getSession as any).mockResolvedValue(user);
    mockGet.mockImplementation(() =>
      Promise.resolve({
        body: "image-bytes",
        size: 11,
        httpMetadata: { contentType: "image/jpeg" },
      }),
    );

    const response = await onRequestGet({ request: get(OWN_KEY), env } as any);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/jpeg");
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(await response.text()).toBe("image-bytes");
    expect(mockGet).toHaveBeenCalledWith(OWN_KEY);
  });
});
