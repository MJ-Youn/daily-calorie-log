import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestPost } from "./update";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

describe("update", () => {
  const mockRun = mock(() => Promise.resolve({ meta: { changes: 1 } }));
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
    mockRun.mockImplementation(() => Promise.resolve({ meta: { changes: 1 } }));
  });

  const post = (body: unknown) =>
    new Request("http://localhost/api/logs/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestPost({ request: post({}), env } as any);
    expect(response.status).toBe(401);
  });

  test("should return 400 for invalid id", async () => {
    (getSession as any).mockResolvedValue(user);

    for (const id of [0, -3, 1.5, "1", undefined]) {
      const response = await onRequestPost({
        request: post({ id, content: "계란", calories: 70 }),
        env,
      } as any);
      expect(response.status).toBe(400);
    }
  });

  test("should return 400 for empty content", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ id: 1, content: "   ", calories: 70 }),
      env,
    } as any);
    expect(response.status).toBe(400);
  });

  test("should return 400 for non-finite calories", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ id: 1, content: "계란", calories: "70" }),
      env,
    } as any);
    expect(response.status).toBe(400);
  });

  test("should return 400 for negative protein", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ id: 1, content: "계란", calories: 70, protein: -1 }),
      env,
    } as any);
    expect(response.status).toBe(400);
  });

  test("should return 400 for invalid category type", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ id: 1, content: "계란", calories: 70, category: 3 }),
      env,
    } as any);
    expect(response.status).toBe(400);
  });

  test("should return 404 when the log does not belong to the user", async () => {
    (getSession as any).mockResolvedValue(user);
    mockRun.mockImplementation(() => Promise.resolve({ meta: { changes: 0 } }));

    const response = await onRequestPost({
      request: post({ id: 99, content: "계란", calories: 70 }),
      env,
    } as any);

    expect(response.status).toBe(404);
    expect(mockBind).toHaveBeenCalledWith("계란", 70, 0, null, 99, "1");
  });

  test("should update the log and keep the negative sign for exercise", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({
        id: 7,
        content: "  런닝 30분  ",
        calories: -320,
        protein: 0,
        category: "EVENING_EXERCISE",
      }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(mockPrepare).toHaveBeenCalledWith(
      "UPDATE activity_logs SET content = ?, calories = ?, protein = ?, category = ? WHERE id = ? AND user_id = ?",
    );
    expect(mockBind).toHaveBeenCalledWith("런닝 30분", -320, 0, "EVENING_EXERCISE", 7, "1");
  });

  test("should default omitted protein and category", async () => {
    (getSession as any).mockResolvedValue(user);

    const response = await onRequestPost({
      request: post({ id: 5, content: "사과", calories: 95 }),
      env,
    } as any);

    expect(response.status).toBe(200);
    expect(mockBind).toHaveBeenCalledWith("사과", 95, 0, null, 5, "1");
  });

  test("should return 500 when the database throws", async () => {
    (getSession as any).mockResolvedValue(user);
    mockRun.mockImplementation(() => Promise.reject(new Error("db down")));

    const response = await onRequestPost({
      request: post({ id: 1, content: "계란", calories: 70 }),
      env,
    } as any);

    expect(response.status).toBe(500);
  });
});
