import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { usePageSeo, usePageTitle } from "@/hooks/use-page-title";

function NotFoundPage() {
  usePageTitle("Page not found");
  usePageSeo("/404");

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-xl overflow-hidden rounded-[28px] border border-border/80 bg-card shadow-[0_20px_80px_rgba(8,12,24,0.55)]">
        <div className="border-b border-border/80 bg-linear-to-r from-[#171c3f] to-[#11162f] px-6 py-5 sm:px-8">
          <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[10px] font-semibold tracking-[0.18em] text-primary uppercase">
            404 Error
          </span>
        </div>

        <div className="px-6 py-8 text-center sm:px-10 sm:py-10">
          <div className="mb-6 text-7xl font-black leading-none tracking-[-0.08em] text-foreground sm:text-8xl">
            404
          </div>

          <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
            This page isn’t here
          </h1>

          <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-muted-foreground sm:text-base">
            The route you tried to open doesn’t exist, or it may have moved.
            Head back to the home page to keep playing and learning.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild className="min-w-40">
              <Link to="/">Go home</Link>
            </Button>

            <Button variant="outline" asChild className="min-w-40">
              <Link to="/pricing">View plans</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NotFoundPage;
