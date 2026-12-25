import Link from "next/link";
import { Calibration } from "@/components/Calibration";

const STEPS = [
  ["Retrieve", "The question is embedded and pgvector returns the ten closest chunks using an HNSW cosine index."],
  ["Gate", "A reranker reads each question and chunk together. If nothing clears the threshold, the refusal is sent and no model is called."],
  ["Generate", "A language model answers from at most three chunks and is told to say so when they do not cover the question."],
  ["Check", "Every number in the answer must appear in the source text. Otherwise the answer is replaced and never cached."],
];

export default function Home() {
  return (
    <>
      <section className="py-14 sm:py-20">
        <h1 className="max-w-4xl text-balance text-5xl font-extrabold leading-[0.98] sm:text-7xl">A support bot that knows when not to answer</h1>
        <p className="mt-6 max-w-2xl text-pretty text-lg text-muted">
          Retrieval augmented customer service for a fictional office supply store, in Indonesian. It reranks what it retrieves,
          refuses what the documents do not cover, and shows you every score behind the decision.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/console" className="btn btn-primary">Ask a question</Link>
          <Link href="/knowledge" className="btn">Read the knowledge base</Link>
        </div>
      </section>

      <section aria-labelledby="why">
        <h2 id="why" className="text-3xl font-bold">Why it reranks</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted">Nine calibration questions from the self-hosted run. Switch the score and watch what a threshold can and cannot do.</p>
        <Calibration />
      </section>

      <section aria-labelledby="how" className="mt-20">
        <h2 id="how" className="text-3xl font-bold">How an answer is built</h2>
        <ol className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="border-t-2 border-line pt-4">
              <h3 className="text-xl font-bold"><span className="num mr-2 text-pass">{i + 1}</span>{title}</h3>
              <p className="mt-2 text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="prompt" className="mt-20 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 id="prompt" className="text-3xl font-bold">The prompt was the bug</h2>
          <p className="mt-3 max-w-xl text-muted">
            With the right chunks already retrieved, the fine-tuned Llama 3.1 8B still refused three of four answerable questions.
            The cause was a fixed refusal sentence in its instructions. Moving the refusal decision to the reranker brought that to zero.
          </p>
        </div>
        <table className="w-full self-end text-left">
          <thead className="text-sm text-muted">
            <tr className="border-b border-line"><th className="py-2 font-medium">Prompt style</th><th className="py-2 text-right font-medium">Answerable questions refused</th></tr>
          </thead>
          <tbody className="num">
            <tr className="border-b border-line"><td className="py-3">Refusal sentence in the instructions</td><td className="py-3 text-right text-2xl font-bold text-stop">3 of 4</td></tr>
            <tr className="border-b border-line"><td className="py-3">Question as the instruction</td><td className="py-3 text-right text-2xl font-bold text-pass">0 of 4</td></tr>
          </tbody>
        </table>
      </section>
    </>
  );
}
