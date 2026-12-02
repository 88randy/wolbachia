import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { expect, test } from "vitest";
import { renderWithI18n } from "../test/render-with-i18n";
import { RefreshIndicator } from "./RefreshIndicator";

const LONG_WAIT_MS = 400; // past the 300 ms delay of the indicator

async function setup() {
  const client = new QueryClient();
  const view = await renderWithI18n(
    <QueryClientProvider client={client}>
      <RefreshIndicator />
    </QueryClientProvider>,
  );
  return { client, view };
}

const hang = () => new Promise<string>(() => undefined);
const wait = () => act(() => new Promise((resolve) => setTimeout(resolve, LONG_WAIT_MS)));

test("a slow first load shows the bar", async () => {
  const { client, view } = await setup();
  void client.query({ queryKey: ["new"], queryFn: hang });
  await wait();
  expect(view.getByText("Actualizando…")).toBeDefined();
});

test("a slow background refetch of cached data shows no bar", async () => {
  const { client, view } = await setup();
  client.setQueryData(["cached"], "rows");
  void client.query({ queryKey: ["cached"], queryFn: hang, staleTime: 0 });
  await wait();
  expect(view.queryByText("Actualizando…")).toBeNull();
});
