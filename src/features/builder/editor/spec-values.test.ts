import { expect, it } from "vitest";

import { slotFilled } from "../slot-filled";
import { nextRouteId } from "./ui-surfaces-section";

it("avoids collisions on each dashboard identifier independently", () => {
  expect(nextRouteId([])).toBe("dashboard");
  expect(
    nextRouteId([
      { id: "availability", path: "/dashboard", tab_label: "Availability" },
      { id: "page-2", path: "/stock", tab_label: "Page 3" },
    ]),
  ).toBe("page-4");
});

it("counts a saved slot only when it contains code", () => {
  expect([undefined, "", " \n\t", " init(); "].map(slotFilled)).toEqual([
    false,
    false,
    false,
    true,
  ]);
});
