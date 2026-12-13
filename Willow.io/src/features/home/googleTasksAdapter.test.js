import { describe, expect, it } from "vitest";
import { adaptGoogleTasks, toHomeTask } from "./googleTasksAdapter";

describe("googleTasksAdapter", () => {
  it("adapts a Google task, keeping the due date string without Date parsing", () => {
    expect(
      toHomeTask({
        id: "abc123",
        title: "Revise anatomy",
        status: "completed",
        due: "2026-12-13T00:00:00.000Z",
      }),
    ).toEqual({
      id: "g-abc123",
      title: "Revise anatomy",
      status: "done",
      dueAt: "2026-12-13",
      source: "google",
      listId: "@default",
      rawId: "abc123",
    });
  });

  it("maps needsAction to not_started and missing due to null", () => {
    const home = toHomeTask({ id: "x1", title: "Read notes", status: "needsAction" });
    expect(home.status).toBe("not_started");
    expect(home.dueAt).toBeNull();
  });

  it("filters deleted tasks before adapting", () => {
    const adapted = adaptGoogleTasks([
      { id: "1", title: "Keep", status: "needsAction", due: "2026-12-13T00:00:00.000Z" },
      { id: "2", title: "Deleted", status: "needsAction", deleted: true },
    ]);
    expect(adapted).toHaveLength(1);
    expect(adapted[0].id).toBe("g-1");
  });
});
