import app from "./app.js";

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log(`LLM Cost Optimizer API listening on http://localhost:${port}`);
});
