import { render, screen, within, fireEvent } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, test } from "vitest";
import { setupI18n } from "../i18n/setup-i18n";
import { RelativeTime } from "./RelativeTime";
import { TrendChart } from "./TrendChart";

describe("analytics accessibility", () => {
  test("relative time exposes the absolute organization time without a pointer", async () => {
    const instance = await setupI18n("en");
    render(
      <I18nextProvider i18n={instance}>
        <RelativeTime
          dateTime="2026-11-05T17:57:00Z"
          timeZone="America/Mexico_City"
          now={Date.parse("2026-11-05T18:00:00Z")}
        />
      </I18nextProvider>,
    );
    const time = screen.getByText("3 minutes ago");
    expect(time.getAttribute("datetime")).toBe("2026-11-05T17:57:00Z");
    expect(time.getAttribute("tabindex")).toBe("0");
    expect(screen.getByText(/Nov 5, 2026.*11:57/)).toBeDefined();
  });
  test("the trend table preserves every label and raw value of the chart", async () => {
    const instance = await setupI18n("en");
    render(
      <I18nextProvider i18n={instance}>
        <TrendChart
          title="Weekly review"
          labels={["Week 1", "Week 2"]}
          series={[
            { id: "reviewed", label: "Reviewed", values: [45, 78] },
            { id: "eggs", label: "With eggs", values: [14, 29], tone: 2 },
          ]}
          valueSuffix="%"
        />
      </I18nextProvider>,
    );
    expect(screen.getByRole("img", { name: "Weekly review" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Show data table" }));
    const table = screen.getByRole("table", { name: "Weekly review" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("Week 2")).toBeDefined();
    expect(within(table).getByText("78%")).toBeDefined();
    expect(within(table).getByText("29%")).toBeDefined();
  });
});
