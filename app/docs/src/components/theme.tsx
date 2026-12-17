"use client";
import { useEffect, useState } from "react";

export function Theme() {
  const [theme, setTheme] = useState("auto");
  useEffect(() => {
    const saved = localStorage.getItem("docs-theme") || "auto";
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);
  function change(value: string) {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    localStorage.setItem("docs-theme", value);
  }
  return (
    <label>
      Tema{" "}
      <select aria-label="Tema" value={theme} onChange={(event) => change(event.target.value)}>
        <option value="auto">Sistema</option>
        <option value="light">Claro</option>
        <option value="dark">Escuro</option>
      </select>
    </label>
  );
}
