import { defineApp } from "convex/server";
import gmiCloud from "@alhwyn/convex-gmi-cloud/convex.config.js";

const app = defineApp();
app.use(gmiCloud);

export default app;
