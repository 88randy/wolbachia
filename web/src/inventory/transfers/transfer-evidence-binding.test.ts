import { createElement } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createApiClient } from "@wolbachia/api-client";
import { expect, test, vi } from "vitest";
import { transfer, TRANSFER_LINE_ID } from "./transfer-fixtures";
import { receptionBody } from "./transfer-reception";
import { useReceptionDraft } from "./use-reception-draft";
import { useTransferUpload } from "./use-transfer-upload";
import type { TransferUploadScope } from "./use-transfer-upload";

const UPLOAD_ID = "00000000-0000-4000-8000-000000000044";
const VERIFIED_AT = "2026-12-03T11:00:00Z";
type Gate = (response: Response) => void;

function photo(): File {
  const bytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const file = new File([bytes], "short.png", { type: "image/png" });
  Object.defineProperty(file, "arrayBuffer", {
    value: () => Promise.resolve(bytes.buffer.slice(0)),
  });
  return file;
}
/** Create, put and finalize each wait on their own deferred promise, never on a timer. */
function deferredServer() {
  const gates: Record<"create" | "put" | "finalize", Gate[]> = {
    create: [],
    put: [],
    finalize: [],
  };
  const wait = (step: keyof typeof gates) =>
    new Promise<Response>((resolve) => {
      gates[step].push(resolve);
    });
  const grant = {
    upload_id: UPLOAD_ID,
    url: `/api/v1/field/uploads/${UPLOAD_ID}/content/`,
    method: "PUT",
    headers: { "Content-Type": "image/png", "Upload-Lease": "synthetic-lease" },
    expires_at: "2026-12-03T12:00:00Z",
  };
  const client = createApiClient({
    baseUrl: "https://test.invalid",
    auth: { kind: "session", getCsrfToken: () => "test-csrf" },
    fetch: (request) => {
      const path = new URL(request.url).pathname;
      if (request.method === "PUT") return wait("put");
      return path.endsWith("/finalize/") ? wait("finalize") : wait("create");
    },
  });
  const verified = () =>
    Response.json({ id: UPLOAD_ID, state: "verified", verified_at: VERIFIED_AT });
  const created = () => Response.json(grant, { status: 201 });
  return { client, gates, verified, created };
}
function scopeOf(client: TransferUploadScope["client"], isCurrentRead = () => true) {
  return {
    client,
    identity: {
      userId: "operator",
      organizationSlug: "test",
      activeCenter: "",
      revision: 0,
      isSettled: true,
      permissions: ["field.upload"],
    },
    isCurrentRead,
    beginWrite: () => ({ signal: new AbortController().signal, isStale: () => false }),
  } satisfies TransferUploadScope;
}
/** The chooser wired as W13 wires it: the finalized id is bound to the short line's photo. */
function setup(scope: TransferUploadScope) {
  const cache = new QueryClient();
  const memory = {};
  const hook = renderHook(
    ({ current }) => {
      const reception = useReceptionDraft(memory);
      const upload = useTransferUpload(current, (id) => {
        reception.verifyPhoto(TRANSFER_LINE_ID, id);
      });
      return { reception, upload };
    },
    {
      initialProps: { current: scope },
      wrapper: ({ children }) => createElement(QueryClientProvider, { client: cache }, children),
    },
  );
  const evidence = () => receptionBody(transfer(), hook.result.current.reception.draft);
  return { ...hook, evidence };
}
/** Answers one deferred step, then waits for the observable consequence (never a timer). */
const step = async (gate: () => Gate | undefined, answer: Response, next: () => void) => {
  await vi.waitFor(() => {
    expect(gate()).toBeDefined();
  });
  await act(async () => {
    gate()?.(answer);
    await Promise.resolve();
  });
  await vi.waitFor(next);
};

const noContent = () => new Response(null, { status: 204 });
const sendBytes = async (server: ReturnType<typeof deferredServer>) => {
  await step(
    () => server.gates.create[0],
    server.created(),
    () => {
      expect(server.gates.put).toHaveLength(1);
    },
  );
  await step(
    () => server.gates.put[0],
    noContent(),
    () => {
      expect(server.gates.finalize).toHaveLength(1);
    },
  );
};

test("a chosen photo binds its finalized id to the line and the submit carries it", async () => {
  const server = deferredServer();
  const { result, evidence } = setup(scopeOf(server.client));
  act(() => {
    result.current.upload.select(photo());
  });
  expect(result.current.upload.proof?.file.name).toBe("short.png");
  expect(evidence().evidence_ids).toEqual([]);
  expect(evidence().missing[0]?.evidence_ids).toEqual([]);
  act(() => {
    result.current.upload.verify();
  });
  expect(result.current.upload.status).toBe("uploading");
  await step(
    () => server.gates.create[0],
    server.created(),
    () => {
      expect(server.gates.put).toHaveLength(1);
    },
  );
  expect(result.current.upload.status).toBe("uploading");
  expect(evidence().evidence_ids).toEqual([]);
  await step(
    () => server.gates.put[0],
    noContent(),
    () => {
      expect(server.gates.finalize).toHaveLength(1);
    },
  );
  expect(evidence().evidence_ids).toEqual([]);
  await step(
    () => server.gates.finalize[0],
    server.verified(),
    () => {
      expect(result.current.upload.status).toBe("verified");
    },
  );
  expect(result.current.upload.proof?.file.name).toBe("short.png");
  expect(evidence().evidence_ids).toEqual([UPLOAD_ID]);
  expect(evidence().missing).toEqual([
    expect.objectContaining({ line_id: TRANSFER_LINE_ID, evidence_ids: [UPLOAD_ID] }),
  ]);
});

test("removing the photo unbinds the id, so the submit stays blocked on the line", async () => {
  const server = deferredServer();
  const { result, evidence } = setup(scopeOf(server.client));
  act(() => {
    result.current.upload.select(photo());
  });
  act(() => {
    result.current.upload.verify();
  });
  await sendBytes(server);
  await step(
    () => server.gates.finalize[0],
    server.verified(),
    () => {
      expect(result.current.upload.status).toBe("verified");
    },
  );
  expect(evidence().evidence_ids).toEqual([UPLOAD_ID]);
  act(() => {
    result.current.upload.select(undefined);
  });
  expect(result.current.upload.proof).toBeNull();
  expect(evidence().evidence_ids).toEqual([]);
  expect(evidence().missing[0]?.evidence_ids).toEqual([]);
});

test("a failed finalize keeps the file, binds nothing and a retry binds the id", async () => {
  const server = deferredServer();
  const { result, evidence } = setup(scopeOf(server.client));
  act(() => {
    result.current.upload.select(photo());
  });
  act(() => {
    result.current.upload.verify();
  });
  await sendBytes(server);
  await step(
    () => server.gates.finalize[0],
    Response.json({ code: "upload_failed" }, { status: 500 }),
    () => {
      expect(result.current.upload.status).toBe("failed");
    },
  );
  expect(result.current.upload.status).toBe("failed");
  expect(result.current.upload.proof?.file.name).toBe("short.png");
  expect(evidence().evidence_ids).toEqual([]);
  act(() => {
    result.current.upload.verify();
  });
  expect(result.current.upload.status).toBe("uploading");
  // The authorized UUID is renewed, not created again.
  const renewed = {
    ...((await server.created().json()) as Record<string, unknown>),
    id: UPLOAD_ID,
    state: "verified",
    verified_at: VERIFIED_AT,
  };
  await step(
    () => server.gates.create[1],
    Response.json(renewed),
    () => {
      expect(result.current.upload.status).toBe("verified");
    },
  );
  expect(result.current.upload.status).toBe("verified");
  expect(evidence().evidence_ids).toEqual([UPLOAD_ID]);
});

test("a session blip while the photo uploads does not cancel it or leave it stuck", async () => {
  const server = deferredServer();
  let isFirstScopeCurrent = true;
  const first = scopeOf(server.client, () => isFirstScopeCurrent);
  const { result, rerender, evidence } = setup(first);
  act(() => {
    result.current.upload.select(photo());
  });
  act(() => {
    result.current.upload.verify();
  });
  await step(
    () => server.gates.create[0],
    server.created(),
    () => {
      expect(server.gates.put).toHaveLength(1);
    },
  );
  // Window focus re-reads /me/: the screen renders again under a new read fence.
  isFirstScopeCurrent = false;
  rerender({ current: scopeOf(server.client) });
  await step(
    () => server.gates.put[0],
    noContent(),
    () => {
      expect(server.gates.finalize).toHaveLength(1);
    },
  );
  await step(
    () => server.gates.finalize[0],
    server.verified(),
    () => {
      expect(result.current.upload.status).toBe("verified");
    },
  );
  expect(evidence().evidence_ids).toEqual([UPLOAD_ID]);
});
