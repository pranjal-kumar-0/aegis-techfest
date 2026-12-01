"use client";
import { useEffect, useState } from "react";

export type AsyncState<T> = { data: T | null; error: unknown; loading: boolean };

/** Runs an async loader whenever `key` changes; ignores results from stale runs. */
export function useAsync<T>(load: (() => Promise<T>) | null, key: string): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ data: null, error: null, loading: Boolean(load) });
  useEffect(() => {
    if (!load) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    let live = true;
    setState((s) => ({ data: s.data, error: null, loading: true }));
    load().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (error: unknown) => live && setState({ data: null, error, loading: false }),
    );
    return () => {
      live = false;
    };
    // load is recreated each render; key is the identity of the request
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
