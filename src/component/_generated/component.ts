/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    jobs: {
      get: FunctionReference<
        "query",
        "internal",
        { jobId: string },
        null | {
          _creationTime: number;
          _id: string;
          attempts: number;
          deadline: number;
          error?: string;
          model: string;
          onComplete?: string;
          outcome?: any;
          requestId: string;
          status: "pending" | "success" | "failed" | "timeout";
          userId?: string;
        },
        Name
      >;
      list: FunctionReference<
        "query",
        "internal",
        { limit?: number; userId?: string },
        Array<{
          _creationTime: number;
          _id: string;
          attempts: number;
          deadline: number;
          error?: string;
          model: string;
          onComplete?: string;
          outcome?: any;
          requestId: string;
          status: "pending" | "success" | "failed" | "timeout";
          userId?: string;
        }>,
        Name
      >;
      submit: FunctionReference<
        "action",
        "internal",
        {
          apiKey: string;
          model: string;
          onComplete?: string;
          payload: any;
          timeoutMs?: number;
          userId?: string;
        },
        string,
        Name
      >;
    };
    lib: {
      chat: FunctionReference<
        "action",
        "internal",
        {
          apiKey: string;
          request: {
            extra?: Record<string, any>;
            max_tokens?: number;
            messages: Array<any>;
            model: string;
            temperature?: number;
          };
          tag?: string;
          userId?: string;
        },
        any,
        Name
      >;
      models: FunctionReference<
        "action",
        "internal",
        { apiKey: string; forceRefresh?: boolean; ttlMs?: number },
        any,
        Name
      >;
      totals: FunctionReference<
        "query",
        "internal",
        { userId?: string },
        Array<{
          _creationTime: number;
          _id: string;
          completionTokens: number;
          model: string;
          promptTokens: number;
          requests: number;
          userId?: string;
        }>,
        Name
      >;
      usage: FunctionReference<
        "query",
        "internal",
        { limit?: number; userId?: string },
        Array<{
          _creationTime: number;
          _id: string;
          completionTokens: number;
          error?: string;
          latencyMs: number;
          model: string;
          promptTokens: number;
          status: "success" | "error";
          tag?: string;
          userId?: string;
        }>,
        Name
      >;
    };
  };
