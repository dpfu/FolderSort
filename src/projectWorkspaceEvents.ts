export type WorkspaceSection = 'board' | 'view' | 'browser' | 'order' | 'sidebar';
const eventName = 'folder-sort-capture-workspace';
type Capture = { projectId: string; values: Partial<Record<WorkspaceSection, unknown>> };

/** Read mounted views synchronously, including camera/scroll updates not yet persisted. */
export function captureMountedWorkspace(projectId: string): Capture['values'] {
  const detail: Capture = { projectId, values: {} };
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(eventName, { detail }));
  return detail.values;
}
export function onWorkspaceCapture(projectId: string, section: WorkspaceSection, snapshot: () => unknown) {
  const capture = (event: Event) => {
    const detail = (event as CustomEvent<Capture>).detail;
    if (detail.projectId === projectId) detail.values[section] = snapshot();
  };
  window.addEventListener(eventName, capture);
  return () => window.removeEventListener(eventName, capture);
}
