import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useGoogleTasks } from "./useGoogleTasks";
import { studyApi } from "../../services/studyApi";

const gisLogin = vi.fn();

vi.mock("@react-oauth/google", () => ({
  useGoogleLogin: () => gisLogin,
  googleLogout: vi.fn(),
}));

vi.mock("../../services/studyApi", () => ({
  studyApi: {
    google: {
      getTasksAccessToken: vi.fn(),
      disconnectTasks: vi.fn(async () => ({ connected: false })),
    },
  },
}));

const TOKEN_KEY = "grove_google_tasks_token";

function googleResponse({ status = 200, items = [] } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ items }),
  };
}

afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  try {
    window.sessionStorage.clear();
  } catch {
    // jsdom storage may be unavailable in some environments.
  }
});

describe("useGoogleTasks", () => {
  it("prefers the backend token and loads tasks from the @default list", async () => {
    studyApi.google.getTasksAccessToken.mockResolvedValue({
      accessToken: "backend-token",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    const fetchMock = vi.fn(async () => googleResponse({
      items: [{ id: "1", title: "Buy milk", status: "needsAction", due: "2026-12-13T00:00:00.000Z" }],
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { result, unmount } = renderHook(() => useGoogleTasks());
    await waitFor(() => expect(result.current.status).toBe("ok"));

    expect(result.current.googleTasks).toHaveLength(1);
    expect(result.current.googleTasks[0].title).toBe("Buy milk");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain("/lists/@default/tasks");
    expect(url).toContain("showCompleted=true");
    expect(url).toContain("showHidden=true");
    expect(url).toContain("maxResults=50");
    expect(options.headers.Authorization).toBe("Bearer backend-token");
    await act(async () => { await result.current.signOut(); });
    unmount();
  });

  it("stays idle when Google Tasks is not connected", async () => {
    studyApi.google.getTasksAccessToken.mockResolvedValue(null);
    const fetchMock = vi.fn(async () => googleResponse({}));
    vi.stubGlobal("fetch", fetchMock);

    const { result, unmount } = renderHook(() => useGoogleTasks());
    await act(async () => {});
    expect(result.current.status).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
    unmount();
  });

  it("clears the stored token and reports error on a 401 from Google", async () => {
    studyApi.google.getTasksAccessToken.mockResolvedValue({
      accessToken: "expired-token",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    vi.stubGlobal("fetch", vi.fn(async () => googleResponse({ status: 401 })));

    const { result, unmount } = renderHook(() => useGoogleTasks());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(window.sessionStorage.getItem(TOKEN_KEY)).toBeNull();
    await act(async () => { await result.current.signOut(); });
    unmount();
  });

  it("login falls back to GIS when there is no backend token", async () => {
    studyApi.google.getTasksAccessToken.mockResolvedValue(null);

    const { result, unmount } = renderHook(() => useGoogleTasks());
    await act(async () => { await result.current.login(); });
    expect(gisLogin).toHaveBeenCalled();
    unmount();
  });

  it("treats an empty @default list as ok, not error", async () => {
    studyApi.google.getTasksAccessToken.mockResolvedValue({
      accessToken: "backend-token",
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    vi.stubGlobal("fetch", vi.fn(async () => googleResponse({ items: [] })));

    const { result, unmount } = renderHook(() => useGoogleTasks());
    await waitFor(() => expect(result.current.status).toBe("ok"));
    expect(result.current.googleTasks).toEqual([]);
    await act(async () => { await result.current.signOut(); });
    unmount();
  });
});
