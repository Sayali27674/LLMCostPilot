import app from "./app.js";

const port = process.env.PORT || 4000;

app.listen(port, '0.0.0.0', () => {
  console.log(`LLM Cost Optimizer API listening on port ${port}`);
});
