import { loadCrossEvents, saveCrossEvents } from './storage.js';

/**
 * Cross-realm poetic event bus (in-memory Pub/Sub + persisted zifeiyu_cross_events queue).
 */
export function createCrossRealmBus(storageOverride) {
  const listeners = new Map();

  function on(eventName, handler) {
    if (!listeners.has(eventName)) {
      listeners.set(eventName, new Set());
    }
    listeners.get(eventName).add(handler);
    return () => off(eventName, handler);
  }

  function off(eventName, handler) {
    listeners.get(eventName)?.delete(handler);
  }

  function emit(eventName, payload) {
    const set = listeners.get(eventName);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // Isolate subscriber errors so realms stay calm
      }
    }
  }

  /**
   * Persist a cross-realm poetic event so the destination realm consumes it on next visit.
   */
  function publishCrossEvent(type, payload = {}, now = Date.now()) {
    const queue = loadCrossEvents(storageOverride, now);
    const entry = {
      id: `ev_${now}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      payload,
      timestamp: now
    };
    queue.push(entry);
    saveCrossEvents(queue, storageOverride);
    emit(`cross:${type}`, entry);
    emit('cross:*', entry);
    return entry;
  }

  /**
   * Pop and return all queued cross-realm events matching `types`, keeping unrelated ones intact.
   */
  function consumeCrossEvents(types) {
    const wanted = new Set(Array.isArray(types) ? types : [types]);
    const queue = loadCrossEvents(storageOverride);
    const matched = [];
    const remaining = [];

    for (const item of queue) {
      if (wanted.has(item.type)) {
        matched.push(item);
      } else {
        remaining.push(item);
      }
    }

    if (matched.length > 0) {
      saveCrossEvents(remaining, storageOverride);
    }
    return matched;
  }

  function peekCrossEvents() {
    return loadCrossEvents(storageOverride);
  }

  return {
    on,
    off,
    emit,
    publishCrossEvent,
    consumeCrossEvents,
    peekCrossEvents
  };
}
