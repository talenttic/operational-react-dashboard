import { jsx as _jsx } from "react/jsx-runtime";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import { LogStoreProvider } from "./logging/LogStore";
import { ThemeProvider } from "./theme/ThemeProvider";
import "./styles.css";
createRoot(document.getElementById("root")).render(_jsx(StrictMode, { children: _jsx(ThemeProvider, { children: _jsx(BrowserRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true }, children: _jsx(LogStoreProvider, { children: _jsx(App, {}) }) }) }) }));
