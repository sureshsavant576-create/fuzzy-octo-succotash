import React from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import App from "./App";
import CustomCursor from "./CustomCursor";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <CustomCursor />
    <App />
  </React.StrictMode>,
);
