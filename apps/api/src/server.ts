import { createApp } from "./app.ts";

const port = Number(process.env.API_PORT ?? 3001);

createApp().listen(port, "127.0.0.1", (error) => {
  if (error) throw error;
  console.log(`API running at http://localhost:${port}/api/health`);
});
