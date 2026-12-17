import LoginForm from "./LoginForm";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/dashboard";
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="card w-full max-w-sm p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">
            H
          </div>
          <h1 className="text-xl font-semibold">HR sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Hiring pipeline dashboard</p>
        </div>
        <LoginForm next={next} />
        {!process.env.HR_PASSWORD && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Demo password: <span className="font-mono font-semibold">demo1234</span>
          </p>
        )}
      </div>
    </main>
  );
}
