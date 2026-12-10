// Imported first by standalone Playwright tools so they work in a fresh sandbox without the test.sh wrapper.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
if (!process.env.PLAYWRIGHT_BROWSERS_PATH && !fs.existsSync(path.join(os.homedir(), ".cache/ms-playwright")) && fs.existsSync("/workspace/work/pw-browsers")) process.env.PLAYWRIGHT_BROWSERS_PATH = "/workspace/work/pw-browsers";
if (fs.existsSync("/workspace/work/pwlibs") && !(process.env.LD_LIBRARY_PATH || "").includes("pwlibs")) process.env.LD_LIBRARY_PATH = "/workspace/work/pwlibs:" + (process.env.LD_LIBRARY_PATH || "");
