import { Link, useParams } from "react-router-dom";

export const DiscoveryLogoutPage = () => {
  const params = useParams();
  const token = params.token;

  return (
    <div className="min-h-[calc(100vh-80px)] bg-slate-50 px-6 py-10 dark:bg-slate-950">
      <div className="mx-auto w-full max-w-3xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900" data-testid="discovery-logout-page">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Discovery Studio</p>
          <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">You are signed out</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            Your discovery session access has been cleared. To continue, return to your invite link and sign in again.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {token ? (
              <Link
                to={`/discovery/invite/${token}`}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                data-testid="discovery-logout-return"
              >
                Return to invite
              </Link>
            ) : (
              <Link
                to="/discovery"
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                data-testid="discovery-logout-discovery"
              >
                Open Discovery Studio
              </Link>
            )}
            <Link
              to="/discovery/privacy"
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 dark:border-slate-700 dark:text-slate-200"
              data-testid="discovery-logout-privacy"
            >
              Privacy & data protection
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
