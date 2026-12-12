import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestPost } from "./create";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

describe("create", () => {
  const mockRun = mock(() => Promise.resolve({ meta: { last_row_id: 10 } }));
  const mockBind = mock(() => ({ run: mockRun }));
  const mockPrepare = mock(() => ({ bind: mockBind }));

  const env = {
    JWT_SECRET: "test-secret",
    DB: {
      prepare: mockPrepare,
    },
  };

  const user = { sub: "1", email: "test@example.com", name: "tester" };

  beforeEach(() => {
    mockPrepare.mockClear();
    mockBind.mockClear();
    mockRun.mockClear();
    (getSession as any).mockClear();
  });

  const post = (body: unknown) =>
    new Request("http://localhost/api/logs/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  test("should store category when provided", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        type: "FOOD",
        content: "계란 2개",
        calories: 140,
        protein: 12,
        category: "BREAKFAST",
        recorded_date: "2026-12-12",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, id: 10 });
    expect(mockPrepare).toHaveBeenCalledWith(
      "INSERT INTO activity_logs (user_id, type, content, calories, protein, recorded_date, category, image_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    );
    expect(mockBind).toHaveBeenCalledWith("1", "FOOD", "계란 2개", 140, 12, "2026-12-12", "BREAKFAST", null);
  });

  test("should keep working without category (backward compatible)", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        type: "FOOD",
        content: "사과",
        calories: 95,
        recorded_date: "2026-12-12",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(mockBind).toHaveBeenCalledWith("1", "FOOD", "사과", 95, 0, "2026-12-12", null, null);
  });

  test("should return 400 for invalid category type", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        type: "FOOD",
        content: "사과",
        calories: 95,
        category: 5,
        recorded_date: "2026-12-12",
      }),
      env,
    } as any);

    expect(response.status).toBe(400);
  });

  test("should store image_key in the user's own folder", async () => {
    (getSession as any).mockResolvedValue(user);

    const imageKey = "users/1/2026-12-12/lunch/8f0c1b7e-1111-2222-3333-444455556666.jpg";
    const response = await onRequestPost({
      request: post({
        type: "FOOD",
        content: "김치찌개",
        calories: 420,
        recorded_date: "2026-12-12",
        image_key: imageKey,
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(mockBind).toHaveBeenCalledWith("1", "FOOD", "김치찌개", 420, 0, "2026-12-12", null, imageKey);
  });

  test("should reject image_key from another user or with path traversal", async () => {
    (getSession as any).mockResolvedValue(user);

    const invalidKeys = [
      "users/2/2026-12-12/lunch/8f0c1b7e.jpg",
      "users/1/../2/2026-12-12/lunch/8f0c1b7e.jpg",
      "users/1/2026-12-12//lunch/8f0c1b7e.jpg",
    ];

    for (const image_key of invalidKeys) {
      const response = await onRequestPost({
        request: post({
          type: "FOOD",
          content: "김치찌개",
          calories: 420,
          recorded_date: "2026-12-12",
          image_key,
        }),
        env,
      } as any);

      expect(response.status).toBe(400);
    }
  });
});
