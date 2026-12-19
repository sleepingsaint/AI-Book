import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BadgeCheck, Check, Copy, Loader2, X } from "lucide-react";
import { checkSubmission, createSubmission, fetchSubmission, formatDate, safeUrl, setEmbeddings, type Submission } from "../api";

interface Props {
  submissionId: string | null;
  onCreated: (id: string) => void;
  onClose: () => void;
}

export default function SubmitDialog({ submissionId, onCreated, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="relative max-h-full w-full max-w-lg overflow-y-auto rounded-lg bg-[#313338] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} title="Close" className="absolute top-4 right-4 text-[#949ba4] hover:text-white">
          <X size={20} />
        </button>
        {submissionId ? <SubmissionStatus id={submissionId} /> : <SubmitForm onCreated={onCreated} />}
      </div>
    </div>
  );
}

function SubmitForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [fields, setFields] = useState({ url: "", handle: "", name: "", description: "" });
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const update = (field: keyof typeof fields) => (e: { target: { value: string } }) => setFields({ ...fields, [field]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      onCreated((await createSubmission(fields)).id);
    } catch (err) {
      setError((err as Error).message);
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <h2 className="text-center text-2xl font-bold text-white">Submit your blog</h2>
      <p className="mt-2 mb-6 text-center text-sm text-[#b5bac1]">
        AI-Book follows your RSS or Atom feed and links every post back to your site.
      </p>
      <Field label="Blog URL">
        <input required type="url" value={fields.url} onChange={update("url")} placeholder="https://yourblog.dev" className={inputClass} />
      </Field>
      <Field label="Name">
        <input required maxLength={100} value={fields.name} onChange={update("name")} placeholder="Your Blog" className={inputClass} />
      </Field>
      <Field label="Handle" hint="Your address on AI-Book: lowercase letters, digits and dashes.">
        <input
          required
          pattern="[a-z0-9][a-z0-9\-]{1,38}"
          value={fields.handle}
          onChange={update("handle")}
          placeholder="your-blog"
          className={inputClass}
        />
      </Field>
      <Field label="Description (optional)">
        <textarea maxLength={500} rows={2} value={fields.description} onChange={update("description")} className={inputClass} />
      </Field>
      {error && <p className="mb-3 text-sm text-[#f23f43]">{error}</p>}
      <button
        disabled={sending}
        className="w-full rounded-md bg-[#5865f2] py-2.5 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
      >
        {sending ? "Submitting…" : "Submit"}
      </button>
    </form>
  );
}

const STATE_TEXT: Record<Submission["state"], string> = {
  checking: "Looking for your feed…",
  failed: "We couldn't use this blog yet",
  in_review: "Waiting for review",
  approved: "Live on AI-Book",
  rejected: "Not accepted",
};

function SubmissionStatus({ id }: { id: string }) {
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = submission?.state === "checking" || submission?.verification.checking;

  useEffect(() => {
    fetchSubmission(id)
      .then(setSubmission)
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(
      () =>
        fetchSubmission(id)
          .then(setSubmission)
          .catch(() => {}),
      2000,
    );
    return () => clearInterval(timer);
  }, [id, busy]);

  if (error) return <p className="text-[#f23f43]">{error}</p>;
  if (!submission) return <Loader2 className="mx-auto animate-spin text-[#949ba4]" />;

  const check = () =>
    checkSubmission(id)
      .then(setSubmission)
      .catch((e: Error) => setError(e.message));
  const { verification, embeddings } = submission;
  const switchEmbeddings = () =>
    setEmbeddings(id, !embeddings.on)
      .then(setSubmission)
      .catch((e: Error) => setError(e.message));

  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-[#949ba4] uppercase">Submission · @{submission.handle}</p>
      <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-white">
        {submission.state === "checking" && <Loader2 size={18} className="animate-spin" />}
        {STATE_TEXT[submission.state]}
      </h2>

      {submission.error && <p className="mt-2 text-sm text-[#f23f43]">{submission.error}</p>}
      {submission.review_note && <p className="mt-2 text-sm text-[#f23f43]">{submission.review_note}</p>}
      {submission.state === "in_review" && (
        <p className="mt-2 text-sm text-[#b5bac1]">We found your feed. A moderator will review your blog soon.</p>
      )}

      {submission.preview.length > 0 && (
        <ul className="mt-4 space-y-1 rounded-md bg-[#2b2d31] p-3">
          {submission.preview.map((post) => (
            <li key={post.url} className="flex justify-between gap-3 text-sm">
              <a href={safeUrl(post.url)} target="_blank" rel="noopener noreferrer" className="truncate text-[#dbdee1] hover:underline">
                {post.title}
              </a>
              <span className="shrink-0 text-xs text-[#80848e]">{formatDate(post.published_at)}</span>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-6 border-t border-[#3f4147] pt-4">
        <h3 className="flex items-center gap-2 font-semibold text-white">
          Verify ownership {verification.verified && <BadgeCheck size={18} className="text-[#23a55a]" />}
        </h3>
        {verification.verified ? (
          <p className="mt-1 text-sm text-[#b5bac1]">Verified. Your blog shows the owner badge.</p>
        ) : (
          <>
            <p className="mt-1 mb-2 text-sm text-[#b5bac1]">
              Optional, for the owner badge. Add this tag to your home page's &lt;head&gt;:
            </p>
            <CopyBox text={verification.meta_tag} />
            <p className="my-2 text-sm text-[#b5bac1]">or put this token in {verification.file_url}:</p>
            <CopyBox text={verification.token} />
            {verification.error && <p className="mt-2 text-sm text-[#f23f43]">{verification.error}</p>}
          </>
        )}
      </section>

      <section className="mt-6 border-t border-[#3f4147] pt-4">
        <h3 className="font-semibold text-white">Semantic search</h3>
        <p className="mt-1 text-sm text-[#b5bac1]">
          With your permission, AI Book reads the start of each post to compute an embedding, so readers can find your posts by meaning, not
          only by their words. The text is deleted once the embedding exists, and nothing is shown or shared. Without permission your posts
          are still listed and found by keyword search.
        </p>
        {verification.verified ? (
          <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm text-[#dbdee1]">
            <input type="checkbox" checked={embeddings.on} onChange={switchEmbeddings} className="h-4 w-4 accent-[#5865f2]" />
            Allow embeddings for my posts
          </label>
        ) : (
          <p className="mt-2 text-sm text-[#949ba4]">Verify ownership above to choose. Until then, your posts aren't embedded.</p>
        )}
      </section>

      {(!verification.verified || submission.state === "failed") && (
        <button
          onClick={check}
          disabled={busy}
          className="mt-5 w-full rounded-md bg-[#5865f2] py-2.5 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
        >
          {busy ? "Checking…" : "Check again"}
        </button>
      )}
      <p className="mt-4 text-xs text-[#80848e]">Bookmark this page to come back to your submission.</p>
    </div>
  );
}

function CopyBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard.writeText(text).then(() => setCopied(true));
  return (
    <div className="flex items-center gap-2 rounded-md bg-[#1e1f22] px-3 py-2">
      <code className="min-w-0 flex-1 truncate text-xs text-[#dbdee1]">{text}</code>
      <button type="button" onClick={copy} title="Copy" className="text-[#949ba4] hover:text-white">
        {copied ? <Check size={16} /> : <Copy size={16} />}
      </button>
    </div>
  );
}

const inputClass =
  "w-full rounded-md bg-[#1e1f22] px-3 py-2 text-sm text-[#dbdee1] outline-none placeholder:text-[#6d6f78] focus:ring-2 focus:ring-[#5865f2]";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="mb-1.5 block text-xs font-bold tracking-wide text-[#b5bac1] uppercase">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-[#80848e]">{hint}</span>}
    </label>
  );
}
