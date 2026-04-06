import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { createCorsMiddleware } from "./cors";

const createResponseStub = () => {
  const headers = new Map<string, string>();
  let statusCode = 200;
  let ended = false;
  return {
    res: {
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
      },
      status: (code: number) => {
        statusCode = code;
        return {
          end: () => {
            ended = true;
          },
        };
      },
    } as unknown as Response,
    getHeader: (name: string) => headers.get(name),
    getStatusCode: () => statusCode,
    isEnded: () => ended,
  };
};

test("createCorsMiddleware sets origin headers for allowed origins", () => {
  const middleware = createCorsMiddleware({
    isAllowedRequestOrigin: (origin) => origin === "https://app.example.com",
  });
  const response = createResponseStub();
  let nextCalled = false;

  middleware(
    {
      method: "GET",
      header: (name: string) => (name === "origin" ? "https://app.example.com" : undefined),
    } as unknown as Request,
    response.res,
    () => {
      nextCalled = true;
    },
  );

  assert.equal(response.getHeader("Access-Control-Allow-Origin"), "https://app.example.com");
  assert.equal(response.getHeader("Access-Control-Allow-Credentials"), "true");
  assert.equal(nextCalled, true);
});

test("createCorsMiddleware omits allow-origin for disallowed origin but keeps base CORS headers", () => {
  const middleware = createCorsMiddleware({
    isAllowedRequestOrigin: () => false,
  });
  const response = createResponseStub();
  let nextCalled = false;

  middleware(
    {
      method: "GET",
      header: (name: string) => (name === "origin" ? "https://evil.example.com" : undefined),
    } as unknown as Request,
    response.res,
    () => {
      nextCalled = true;
    },
  );

  assert.equal(response.getHeader("Access-Control-Allow-Origin"), undefined);
  assert.equal(
    response.getHeader("Access-Control-Allow-Headers"),
    "Content-Type, Authorization, x-correlation-id, x-csrf-token, x-csrf-bypass-token",
  );
  assert.equal(nextCalled, true);
});

test("createCorsMiddleware terminates OPTIONS preflight with 204", () => {
  const middleware = createCorsMiddleware({
    isAllowedRequestOrigin: () => true,
  });
  const response = createResponseStub();
  let nextCalled = false;

  middleware(
    {
      method: "OPTIONS",
      header: () => "https://app.example.com",
    } as unknown as Request,
    response.res,
    () => {
      nextCalled = true;
    },
  );

  assert.equal(response.getStatusCode(), 204);
  assert.equal(response.isEnded(), true);
  assert.equal(nextCalled, false);
});
