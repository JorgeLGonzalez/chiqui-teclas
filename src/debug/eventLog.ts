/**
 * The debug event log (SPEC: Built for AI agents, Event log). It hears every
 * bus event, numbers it, keeps the latest ones for `events(n)`, and writes
 * each one as a single line: `[chiqui]` and then the event as JSON, such as
 * `[chiqui] {"seq":4,"name":"hit","payload":{"letter":"A","score":1}}`.
 */
import type { AnyBusEvent, EventBus } from '../game/bus';

/** A bus event as the log keeps it. `seq` counts from 1 in the order events were sent. */
export type DebugEvent = AnyBusEvent & { readonly seq: number };

export const LOG_PREFIX = '[chiqui]';

export interface EventLog {
  /** The last `count` events, oldest first. */
  latest(count: number): DebugEvent[];
  /** The events after `seq`, oldest first. */
  since(seq: number): DebugEvent[];
  /** The number of the last event, or 0 before the first. */
  readonly lastSeq: number;
  stop(): void;
}

export interface EventLogOptions {
  /** How many events to keep; older ones are dropped. */
  readonly kept: number;
  /** Writes one line; `console.log` in the app. */
  readonly write: (line: string) => void;
}

export function createEventLog(bus: EventBus, { kept, write }: EventLogOptions): EventLog {
  const events: DebugEvent[] = [];
  let lastSeq = 0;
  const stop = bus.onAny((event) => {
    lastSeq += 1;
    const entry: DebugEvent = { seq: lastSeq, ...event };
    events.push(entry);
    if (events.length > kept) {
      events.splice(0, events.length - kept);
    }
    write(`${LOG_PREFIX} ${JSON.stringify(entry)}`);
  });
  return {
    latest: (count) => (count > 0 ? events.slice(-count) : []),
    since: (seq) => events.filter((e) => e.seq > seq),
    get lastSeq() {
      return lastSeq;
    },
    stop,
  };
}
