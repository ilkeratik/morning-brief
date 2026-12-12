import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Relative base ("./") ensures the built app works on both
// Vercel root ("/") and GitHub Pages subpath ("/morning-brief/").
export default defineConfig({
  plugins: [react()],
  base: "./"
});
