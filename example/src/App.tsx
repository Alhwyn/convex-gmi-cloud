import { useAction, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import "./App.css";
export default function App() {
  const chat = useAction(api.example.chat);
  const usage = useQuery(api.example.usage);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState("deepseek-ai/DeepSeek-V3.2");
  const [result, setResult] = useState("");
  return (
    <main>
      <h1>GMI Cloud + Convex</h1>
      <p>
        Configure Convex authentication and sign in before calling this example.
      </p>
      <input
        aria-label="Model"
        value={model}
        onChange={(e) => setModel(e.target.value)}
      />
      <textarea
        aria-label="Prompt"
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
      />
      <button
        onClick={() => {
          void chat({ prompt, model })
            .then((r) => setResult(JSON.stringify(r, null, 2)))
            .catch((e) => setResult(String(e)));
        }}
      >
        Send
      </button>
      <pre>{result}</pre>
      <h2>Your usage</h2>
      <pre>{JSON.stringify(usage, null, 2)}</pre>
    </main>
  );
}
