import ApplyShell from "../ApplyShell";

export default async function ThanksPage({ searchParams }: PageProps<"/apply/thanks">) {
  const sp = await searchParams;
  const name = typeof sp.name === "string" ? sp.name.slice(0, 40) : "";
  return (
    <ApplyShell title="Application received">
      <div className="card p-10 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-600">✓</div>
        <h2 className="text-xl font-semibold">Thank you{name ? `, ${name}` : ""}!</h2>
        <p className="mx-auto mt-2 max-w-md text-slate-600">
          We've received your application. Our team will review it and get back to you by email, usually within 5 working days.
        </p>
      </div>
    </ApplyShell>
  );
}
