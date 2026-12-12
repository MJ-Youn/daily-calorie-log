import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestPost } from "./delete";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

describe("logs/delete", () => {
  const user = { sub: "1", email: "test@example.com", name: "tester" };

  let existingRow: { image_key: string | null } | null;
  let remainingRow: { count: number } | null;

  const mockRun = mock(() => Promise.resolve({ success: true, meta: { changes: 1 } }));
  const mockBucketDelete = mock(() => Promise.resolve());

  const mockPrepare = mock((sql: string) => {
    if (sql.startsWith("SELECT image_key")) {
      return { bind: () => ({ first: () => Promise.resolve(existingRow) }) };
    }
    if (sql.startsWith("SELECT COUNT")) {
      return { bind: () => ({ first: () => Promise.resolve(remainingRow) }) };
    }
    return { bind: () => ({ run: mockRun }) };
  });

  const env = {
    JWT_SECRET: "test-secret",
    DB: { prepare: mockPrepare },
    BUCKET: { delete: mockBucketDelete },
  };

  beforeEach(() => {
    existingRow = { image_key: null };
    remainingRow = { count: 0 };
    mockPrepare.mockClear();
    mockRun.mockClear();
    mockBucketDelete.mockClear();
    (getSession as any).mockClear();
  });

  const post = (body: unknown) =>
    new Request("http://localhost/api/logs/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestPost({ request: post({ id: 5 }), env } as any);
    expect(response.status).toBe(401);
  });

  test("should return 404 when the log does not belong to the user", async () => {
    (getSession as any).mockResolvedValue(user);
    existingRow = null;

    const response = await onRequestPost({ request: post({ id: 5 }), env } as any);
    expect(response.status).toBe(404);
    expect(mockRun).not.toHaveBeenCalled();
  });

  test("should delete a log without an image and keep R2 untouched", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({ request: post({ id: 5 }), env } as any);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockBucketDelete).not.toHaveBeenCalled();
  });

  test("should delete the R2 object when no other log uses the image", async () => {
    (getSession as any).mockResolvedValue(user);
    const imageKey = "users/1/2026-12-12/lunch/8f0c1b7e-1111-2222-3333-444455556666.jpg";
    existingRow = { image_key: imageKey };
    remainingRow = { count: 0 };

    const response = await onRequestPost({ request: post({ id: 5 }), env } as any);

    expect(response.status).toBe(200);
    expect(mockBucketDelete).toHaveBeenCalledTimes(1);
    expect(mockBucketDelete).toHaveBeenCalledWith(imageKey);
  });

  test("should keep the R2 object while another log still references it", async () => {
    (getSession as any).mockResolvedValue(user);
    existingRow = { image_key: "users/1/2026-12-12/lunch/8f0c1b7e.jpg" };
    remainingRow = { count: 1 };

    const response = await onRequestPost({ request: post({ id: 5 }), env } as any);

    expect(response.status).toBe(200);
    expect(mockBucketDelete).not.toHaveBeenCalled();
  });
});
