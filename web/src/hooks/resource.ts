import { useSyncExternalStore } from 'react';

type Snapshot<T> = { data: T | null; loading: boolean; error: boolean };

export function createResource<T>(fetchData: () => Promise<T>) {
  const listeners = new Set<() => void>();
  let snapshot: Snapshot<T> = { data: null, loading: true, error: false };
  let stale = true;
  let generation = 0;

  function publish(next: Snapshot<T>) {
    snapshot = next;
    listeners.forEach(listener => listener());
  }

  async function reload() {
    const request = ++generation;
    stale = false;
    publish({ ...snapshot, loading: true, error: false });
    try {
      const data = await fetchData();
      if (request === generation) publish({ data, loading: false, error: false });
    } catch {
      if (request === generation) publish({ ...snapshot, loading: false, error: true });
    }
  }

  function invalidate() {
    if (listeners.size) void reload();
    else stale = true;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (stale) void reload();
    return () => { listeners.delete(listener); };
  }

  return { subscribe, getSnapshot: () => snapshot, reload, invalidate };
}

export function useResource<T>(resource: ReturnType<typeof createResource<T>>) {
  const state = useSyncExternalStore(resource.subscribe, resource.getSnapshot);
  return { ...state, reload: resource.reload };
}
