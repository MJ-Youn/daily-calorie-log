import { expect, test, describe, mock, beforeEach } from "bun:test";
import { onRequestGet } from "./frequent";
import { getSession } from "../auth/me";

// Mock getSession
mock.module("../auth/me", () => ({
  getSession: mock(),
}));

describe("frequent", () => {
  const mockAll = mock(() => Promise.resolve({ results: [] }));
  const mockBind = mock(() => ({ all: mockAll }));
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
    mockAll.mockClear();
    mockAll.mockImplementation(() => Promise.resolve({ results: [] }));
    (getSession as any).mockClear();
  });

  const get = () => new Request("http://localhost/api/logs/frequent", { method: "GET" });

  test("should return 401 if user is not authenticated", async () => {
    (getSession as any).mockResolvedValue(null);

    const response = await onRequestGet({ request: get(), env } as any);
    expect(response.status).toBe(401);
  });

  test("should return frequent items ordered by use count", async () => {
    (getSession as any).mockResolvedValue(user);
    const items = [
      { type: "FOOD", content: "계란 2개", calories: 140, protein: 12, category: "BREAKFAST", use_count: 9 },
    ];
    mockAll.mockImplementation(() => Promise.resolve({ results: items }));

    const response = await onRequestGet({ request: get(), env } as any);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items });

    const sql = mockPrepare.mock.calls[0][0] as string;
    expect(sql).toContain("GROUP BY type, content, calories, protein, category");
    expect(sql).toContain("ORDER BY use_count DESC, MAX(created_at) DESC");
    expect(sql).toContain("LIMIT 8");
    expect(mockBind).toHaveBeenCalledWith("1");
  });

  test("should return 500 when the database throws", async () => {
    (getSession as any).mockResolvedValue(user);
    mockAll.mockImplementation(() => Promise.reject(new Error("db down")));

    const response = await onRequestGet({ request: get(), env } as any);
    expect(response.status).toBe(500);
  });
});
