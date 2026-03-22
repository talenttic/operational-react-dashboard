import { DataProvider } from "@refinedev/core";
import simpleRestDataProvider from "@refinedev/simple-rest";
import { createLogEvent } from "@shared/logging";
import { API_URL } from "../config/runtime";

export const buildDataProvider = (
  onLog: (entry: ReturnType<typeof createLogEvent>) => void,
): DataProvider => {
  const base = simpleRestDataProvider(API_URL);

  const wrap = async <T,>(
    event: string,
    payload: unknown,
    fn: () => Promise<T>,
  ): Promise<T> => {
    const correlationId = crypto.randomUUID();

    onLog(
      createLogEvent({
        direction: "out",
        source: "dataProvider",
        event,
        payload,
        correlationId,
      }),
    );

    try {
      const result = await fn();
      onLog(
        createLogEvent({
          direction: "in",
          source: "dataProvider",
          event: `${event}_response`,
          payload: result,
          status: "ok",
          correlationId,
        }),
      );
      return result;
    } catch (error) {
      onLog(
        createLogEvent({
          direction: "in",
          source: "dataProvider",
          event: `${event}_response`,
          payload: {
            message: error instanceof Error ? error.message : "Unknown error",
          },
          status: "error",
          correlationId,
        }),
      );
      throw error;
    }
  };

  return {
    getApiUrl: base.getApiUrl,
    getList: (params) => wrap("getList", params, () => base.getList(params)),
    getOne: (params) => wrap("getOne", params, () => base.getOne(params)),
    create: (params) => wrap("create", params, () => base.create(params)),
    update: (params) => wrap("update", params, () => base.update(params)),
    deleteOne: (params) => wrap("deleteOne", params, () => base.deleteOne(params)),
    custom: (params) => wrap("custom", params, () => base.custom?.(params) as Promise<any>),
    getMany: (params) => wrap("getMany", params, () => base.getMany?.(params) as Promise<any>),
  };
};
