import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/base.css";
import "./taller/theme.css";
import { TallerApp } from "./taller/TallerApp";

createRoot(document.getElementById("root")!).render(<StrictMode><TallerApp /></StrictMode>);
