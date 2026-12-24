import type { RouteObject } from "react-router";
import { ErrorPage } from "./pages/ErrorPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";
import { StatusPage } from "./pages/StatusPage.tsx";

export const routes: RouteObject[] = [
  {
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <StatusPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];
