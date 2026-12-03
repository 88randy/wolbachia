import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { it } from "node:test";

import { CredentialStore, EMPTY_CREDENTIALS } from "../src/auth/credential-store.ts";
import { RemoteSessionEnded, SessionRequests } from "../src/auth/session-requests.ts";
import { createIncidentRemote } from "../src/features/incidents/remote.ts";
import { deferred, memorySecrets } from "./support/auth-fakes.ts";

import { incidentType, ownIncident } from "./support/incident-fixtures.ts";

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
}

async function createSession() {
  const credentials = new CredentialStore(memorySecrets());
  await credentials.update(() => ({
    ...EMPTY_CREDENTIALS,
    origin: "https://incident-api.example.invalid",
    sessionId: randomUUID(),
    pair: { access: randomUUID(), refresh: randomUUID() },
  }));
  const requests = new SessionRequests({
    credentials,
    isOnline: () => true,
    refresh: () => Promise.reject(new Error("Unexpected refresh.")),
    endSession: () => credentials.markEnded(credentials.getSnapshot().sessionId),
  });
  return { credentials, requests };
}

void it("walks every own-incident cursor page, reads types and advances the read cursor through the generated client", async () => {
  const { credentials, requests } = await createSession();
  const first = ownIncident(),
    second = ownIncident(),
    type = incidentType();
  const sent: Request[] = [];
  const base = "https://incident-api.example.invalid/api/v1/incidents/mine/";
  const remote = createIncidentRemote({
    tokens: credentials,
    requests,
    fetch: async (request) => {
      sent.push(request);
      const url = new URL(request.url);
      if (url.pathname.endsWith("/incident-types/"))
        return jsonResponse({ count: 1, next: null, previous: null, results: [type] });
      if (url.pathname.endsWith("/read-cursor/")) {
        const body = (await request.json()) as { last_read_revision: number };
        return jsonResponse({ last_read_revision: body.last_read_revision + 1 });
      }
      return url.searchParams.get("cursor") === "cD0y%3D"
        ? jsonResponse({ next: null, previous: base, results: [second] })
        : jsonResponse({ next: `${base}?cursor=cD0y%253D`, previous: null, results: [first] });
    },
  });

  assert.deepEqual(await remote.readTypes(), [type]);
  assert.deepEqual(await remote.readMine(), [first, second]);
  assert.equal(await remote.markRead(first.id, 2), 3);
  const [typeRequest, firstPage, secondPage, cursor] = sent;
  assert.ok(typeRequest && firstPage && secondPage && cursor);
  assert.equal(new URL(typeRequest.url).searchParams.get("reportable"), "true");
  assert.equal(new URL(firstPage.url).searchParams.has("cursor"), false);
  assert.equal(new URL(secondPage.url).searchParams.get("cursor"), "cD0y%3D");
  assert.equal(new URL(cursor.url).pathname, `/api/v1/incidents/${first.id}/read-cursor/`);
  assert.equal(cursor.method, "POST");
  assert.ok(sent.every((request) => request.credentials === "omit"));
  assert.ok(
    sent.every(
      (request) =>
        request.headers.get("Authorization") === `Bearer ${credentials.getAccessToken() ?? ""}`,
    ),
  );
});

void it("refuses late incident responses after session replacement, issuer replacement or revocation", async () => {
  for (const change of ["session", "issuer", "ended"]) {
    const { credentials, requests } = await createSession();
    const entered = deferred<undefined>();
    const reply = deferred<Response>();
    const remote = createIncidentRemote({
      tokens: credentials,
      requests,
      fetch: () => {
        entered.resolve(undefined);
        return reply.promise;
      },
    });
    const reading = remote.readMine();
    await entered.promise;
    if (change === "ended") await credentials.markEnded(credentials.getSnapshot().sessionId);
    else
      await credentials.update((current) => ({
        ...current,
        ...(change === "session"
          ? { sessionId: randomUUID() }
          : { origin: "https://replacement.example.invalid" }),
      }));
    reply.resolve(jsonResponse({ next: null, previous: null, results: [ownIncident()] }));

    await assert.rejects(reading, RemoteSessionEnded);
  }
});
