import { Metadata } from "next";
import Link from "next/link";
import { BlogPost, fmtDate } from "@/lib/types";
import BlogLeadForm from "@/components/BlogLeadForm";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

async function getPost(slug: string): Promise<BlogPost | null> {
  try {
    const res = await fetch(`${API_URL}/blog/${slug}`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data: BlogPost };
    return json.data;
  } catch {
    return null;
  }
}

async function getBrandName(): Promise<string> {
  try {
    const res = await fetch(`${API_URL}/settings/branding/public`, { next: { revalidate: 300 } });
    if (!res.ok) return "Thanjai Property";
    const json = (await res.json()) as { data?: { appName?: string } };
    return json.data?.appName || "Thanjai Property";
  } catch {
    return "Thanjai Property";
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const [post, brandName] = await Promise.all([getPost(params.slug), getBrandName()]);
  if (!post) return { title: `Post not found — ${brandName}` };
  const description = post.excerpt || post.body.replace(/\s+/g, " ").slice(0, 160);
  return {
    title: `${post.title} — ${brandName}`,
    description,
    openGraph: {
      title: post.title,
      description,
      type: "article",
      images: post.coverImageUrl ? [post.coverImageUrl] : undefined,
    },
    twitter: {
      card: post.coverImageUrl ? "summary_large_image" : "summary",
      title: post.title,
      description,
    },
  };
}

export default async function BlogPostPage({ params }: { params: { slug: string } }) {
  const post = await getPost(params.slug);
  if (!post) return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-6 sm:p-8">
      <h1 className="text-2xl font-semibold text-slate-950">Article unavailable</h1>
      <Link href="/blog" className="mt-3 inline-flex text-sm font-semibold text-indigo-700 hover:underline">Back to Insights &amp; Guides</Link>
    </section>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <article className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-card">
        {post.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.coverImageUrl} alt="" className="max-h-[24rem] w-full aspect-[16/9] object-cover" />
        )}
        <div className="p-5 sm:p-9">
          <Link href="/blog" className="text-sm font-semibold text-indigo-700 hover:underline">Back to Insights &amp; Guides</Link>
          <h1 className="mt-4 break-words text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{post.title}</h1>
          <p className="mt-3 text-sm text-slate-600">
            {post.author?.name ? `${post.author.name} · ` : ""}{fmtDate(post.publishedAt)}
          </p>
          <div className="mt-6 whitespace-pre-wrap break-words border-t border-slate-100 pt-6 text-base leading-7 text-slate-700">{post.body}</div>
        </div>
      </article>
      <aside className="lg:sticky lg:top-8 lg:h-fit">
        <BlogLeadForm sourceTag={post.slug} />
      </aside>
    </div>
  );
}
