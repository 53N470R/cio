import { AccountProvider } from "./accounts";
import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./api";
import { PreferencesProvider } from "./preferences";
import { Shell } from "./components/Shell";
import { DashboardPage } from "./pages/Dashboard";
import { RelatedNewsDemo } from "./pages/RelatedNewsDemo";
import { DetailPage } from "./pages/Detail";
import {
  NotificationsPage,
  WatchlistsPage,
  BriefPage,
  SourcesPage,
  SettingsPage,
  HealthPage,
  MarketsPage,
} from "./pages/Research";
import "./styles.css";
import "./minimal.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AccountProvider>
        <PreferencesProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<DashboardPage />} />
                <Route path="bfs" element={<RelatedNewsDemo />} />
                <Route path="event/:id" element={<DetailPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="watchlists" element={<WatchlistsPage />} />
                <Route path="brief" element={<BriefPage />} />
                <Route path="sources" element={<SourcesPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="health" element={<HealthPage />} />
                <Route path="commodities-fx" element={<MarketsPage />} />
                <Route path=":domain" element={<DashboardPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </PreferencesProvider>
      </AccountProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (
              worker.state === "installed" &&
              navigator.serviceWorker.controller
            )
              window.dispatchEvent(new Event("atlas-update"));
          });
        });
      })
      .catch(() => {});
  });
