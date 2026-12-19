#!/usr/bin/env node
/**
 * Deploys the built `dist/` folder (+ `vercel.json`) to Vercel production
 * using the Vercel REST API and `process.env.VERCEL_TOKEN`.
 */
import fs from "node:fs";
import path from "node:path";

const token = process.env.VERCEL_TOKEN;
if (!token) {
  console.error("VERCEL_TOKEN environment variable is not set.");
  process.exit(1);
}

function walk(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full, base));
    } else {
      results.push({
        file: path.relative(base, full).replace(/\\/g, "/"),
        data: fs.readFileSync(full, "utf8"),
        encoding: "utf-8"
      });
    }
  }
  return results;
}

const apiFiles = fs.existsSync("api")
  ? walk("api").map((entry) => ({ ...entry, file: `api/${entry.file}` }))
  : [];

const files = [
  ...walk("dist"),
  ...apiFiles,
  {
    file: "vercel.json",
    data: fs.readFileSync("vercel.json", "utf8"),
    encoding: "utf-8"
  }
];

const res = await fetch("https://api.vercel.com/v13/deployments", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    name: "morning-brief",
    target: "production",
    projectSettings: { framework: null },
    files
  })
});

const data = await res.json();
if (!res.ok) {
  console.error("Deploy failed:", res.status, JSON.stringify(data));
  process.exit(1);
}

let state = data.readyState;
let finalData = data;
for (let i = 0; i < 20 && state !== "READY" && state !== "ERROR"; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const check = await fetch(`https://api.vercel.com/v13/deployments/${data.id}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  finalData = await check.json();
  state = finalData.readyState;
}

if (state !== "READY") {
  console.error("Deployment ended in state:", state);
  process.exit(1);
}

console.log("Deployed:", state, JSON.stringify(finalData.alias || [finalData.url]));
