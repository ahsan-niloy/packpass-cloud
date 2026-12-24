import { useCallback, useEffect, useState } from "react";
import type { z } from "zod";
import { apiGet, ApiError } from "./api.ts";

type State<Data> =
  { status: "loading" } | { status: "ready"; data: Data } | { status: "failed"; error: ApiError };

/** Loads something when the page opens. Keep `schema` outside the component. */
export function useApi<Schema extends z.ZodType>(path: `/${string}`, schema: Schema) {
  const [state, setState] = useState<State<z.output<Schema>>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiGet(path, schema, controller.signal).then(
      (data) => setState({ status: "ready", data }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "failed",
          error:
            error instanceof ApiError
              ? error
              : new ApiError("unknown", "Something went wrong. Please try again."),
        });
      },
    );
    return () => controller.abort();
  }, [path, schema, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}
