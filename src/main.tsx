import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import { ManualApp } from "./ManualApp";

createRoot(document.getElementById("root")!).render(<StrictMode><ManualApp /></StrictMode>);
