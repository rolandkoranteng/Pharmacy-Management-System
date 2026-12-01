import { spawn } from "node:child_process";

const child = spawn("npx", ["electron", "."], {
  stdio: "inherit",
  shell: true,
  env: {
    ...process.env,
    ELECTRON_DEV_URL: "http://127.0.0.1:3000",
  },
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
