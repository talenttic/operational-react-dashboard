import { Link } from "react-router-dom";

export const DiscoveryPrivacyPage = () => {
  return (
    <div className="min-h-[calc(100vh-80px)] bg-slate-50 px-6 py-10 dark:bg-slate-950">
      <div className="mx-auto w-full max-w-3xl">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900" data-testid="discovery-privacy-page">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Discovery Studio</p>
          <h1 className="mt-2 text-3xl font-semibold text-slate-900 dark:text-white">Privacy & Data Protection</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            This page summarizes how discovery data is handled for invite-only sessions. It is a plain-language
            explanation intended to be easy to scan. It is not legal advice.
          </p>

          <div className="mt-6 space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Data coverage</h2>
              <p className="mt-2">
                If your organization has already executed a data privacy agreement or NDA with us, that agreement
                governs all discovery session content and related communications.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Hosting region</h2>
              <p className="mt-2">
                Discovery Studio is hosted in Germany. Data is processed and stored within that region and is subject
                to GDPR protections.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Access & visibility</h2>
              <p className="mt-2">
                Only collaborators explicitly invited to a session can view or edit discovery data. Access is protected
                by invite tokens and short-lived access credentials.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Retention</h2>
              <p className="mt-2">
                Discovery content is retained according to your organization&apos;s agreement and applicable regulatory
                requirements. Contact your account owner if you need a copy or deletion request.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 dark:border-slate-700 dark:text-slate-200"
              data-testid="discovery-privacy-home"
            >
              Return to dashboard
            </Link>
            <Link
              to="/discovery"
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              data-testid="discovery-privacy-discovery"
            >
              Open Discovery Studio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
