export function toHomeTask(gTask, listId = "@default") {
  return {
    id: `g-${gTask.id}`,
    title: gTask.title || "Untitled",
    status: gTask.status === "completed" ? "done" : "not_started",
    dueAt: gTask.due?.slice(0, 10) ?? null,
    source: "google",
    listId: gTask.listId || listId,
    rawId: gTask.id,
  };
}

export function adaptGoogleTasks(gTasks = [], listId = "@default") {
  return (gTasks || [])
    .filter((gTask) => gTask && gTask.deleted !== true)
    .map((gTask) => toHomeTask(gTask, listId));
}
