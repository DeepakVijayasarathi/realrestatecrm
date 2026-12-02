"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card, EmptyState, ErrorBanner, Spinner } from "@/components/ui";
import { ArrowUpRightIcon } from "@/components/icons";
import { fmtDate } from "@/lib/types";

interface PostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  coverImageUrl?: string | null;
  publishedAt?: string | null;
}

export default function BlogIndexPage() {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ data: PostSummary[] }>("/blog").then((r) => setPosts(r.data)).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <header className="rounded-3xl border border-indigo-100 bg-white/75 p-6 sm:p-9">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Insights &amp; Guides</h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">Market trends, buying guides, and neighborhood spotlights.</p>
      </header>
      {error ? <ErrorBanner message={error} /> : !posts ? <Spinner /> : posts.length === 0 ? (
        <Card><EmptyState message="No articles published yet — check back soon." /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <Link key={p.id} href={`/blog/${p.slug}`} className="group rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700">
              <Card className="h-full overflow-hidden group-hover:shadow-card-hover">
                {p.coverImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.coverImageUrl} alt="" className="aspect-[16/9] w-full object-cover" />
                )}
                <div className="p-5">
                  <p className="mb-2 text-xs font-medium text-indigo-700">{fmtDate(p.publishedAt)}</p>
                  <h2 className="flex items-start justify-between gap-2 text-base font-semibold text-slate-950">
                    {p.title}<ArrowUpRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                  </h2>
                  {p.excerpt && <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{p.excerpt}</p>}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
