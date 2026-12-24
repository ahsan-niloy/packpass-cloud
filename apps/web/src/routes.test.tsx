// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { routes } from "./routes.tsx";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const open = (path: string, pages = routes) =>
  render(<RouterProvider router={createMemoryRouter(pages, { initialEntries: [path] })} />);

const library = {
  id: 1,
  mapKey: "library",
  name: "Library",
  rooms: 6,
  capacity: 200,
  isOpen: true,
};

const workingApi: typeof fetch = async (input) =>
  Response.json(String(input).endsWith("/venues") ? { venues: [library] } : { status: "ok" });

test("the status page shows buildings from the API", async () => {
  fetchMock.mockImplementation(workingApi);
  open("/");
  expect(await screen.findByText("Library")).toBeTruthy();
  expect(await screen.findAllByText("Working")).toHaveLength(2);
});

test("the status page explains when the API is stopped, and can try again", async () => {
  // What the development server answers when it cannot reach the API.
  fetchMock.mockImplementation(async () => new Response("", { status: 502 }));
  open("/");
  expect(await screen.findByText(/PackPass is not answering/)).toBeTruthy();
  expect(await screen.findAllByText("Not answering")).toHaveLength(2);

  fetchMock.mockImplementation(workingApi);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Library")).toBeTruthy();
});

test("an error message from the API is shown as written", async () => {
  fetchMock.mockImplementation(async () =>
    Response.json(
      { error: { code: "internal_error", message: "A clear message.", requestId: "1" } },
      { status: 500 },
    ),
  );
  open("/");
  expect(await screen.findByText("A clear message.")).toBeTruthy();
});

test("an unknown address shows the not found page", async () => {
  open("/nothing-here");
  expect(await screen.findByRole("heading", { name: "This page does not exist" })).toBeTruthy();
});

test("a broken page shows the error screen", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Broken = () => {
    throw new Error("broken");
  };
  open("/", [{ ...routes[0]!, index: false, children: [{ index: true, element: <Broken /> }] }]);
  expect(await screen.findByRole("heading", { name: "Something went wrong" })).toBeTruthy();
});
