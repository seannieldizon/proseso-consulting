const MESSAGES = {
  not_found: {
    title: "No results yet",
    body: "The registrations have not been processed on this machine. Run this command in the project folder, then refresh this page.",
  },
  unreadable: {
    title: "The results could not be read",
    body: "results.json is damaged or was made by a different version. Run the processor again to replace it, then refresh this page.",
  },
};

export function LoadProblem({ problem }: { problem: keyof typeof MESSAGES }) {
  const { title, body } = MESSAGES[problem];
  return (
    <section className="rounded-md border border-line bg-white px-6 py-12 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      <code className="mt-4 inline-block rounded bg-canvas px-3 py-2 font-mono text-sm">npm run process</code>
    </section>
  );
}
