import { FormEvent, useState } from 'react'
import { MessageCircle, Send, X } from 'lucide-react'
import { sendSupportMessage } from '@/api/support'

export function SupportWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedSubject = subject.trim()
    const trimmedMessage = message.trim()
    if (!trimmedSubject || !trimmedMessage) return

    setIsSending(true)
    setError(null)
    try {
      await sendSupportMessage(trimmedSubject, trimmedMessage)
      setSubject('')
      setMessage('')
      setSent(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send your message')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div className="fixed right-5 bottom-20 z-50 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          id="support-panel"
          role="dialog"
          aria-labelledby="support-title"
          className="w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-xl"
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 id="support-title" className="text-sm font-semibold">Contact support</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">Send us a message and we’ll take a look.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Close support"
            >
              <X className="size-4" />
            </button>
          </header>

          {sent ? (
            <div className="space-y-3 p-4">
              <p className="text-sm text-foreground">Your message has been sent. Thanks for letting us know.</p>
              <button
                type="button"
                onClick={() => setSent(false)}
                className="text-sm font-medium text-primary hover:underline"
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3 p-4">
              <label htmlFor="support-subject" className="sr-only">Subject</label>
              <input
                id="support-subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                maxLength={160}
                placeholder="Subject"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                required
              />
              <label htmlFor="support-message" className="sr-only">Your message</label>
              <textarea
                id="support-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={4000}
                rows={5}
                placeholder="How can we help?"
                className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
                required
              />
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">{message.length}/4000</span>
                <button
                  type="submit"
                  disabled={isSending || !subject.trim() || !message.trim()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/85 disabled:pointer-events-none disabled:opacity-50"
                >
                  <Send className="size-3.5" />
                  {isSending ? 'Sending' : 'Send'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="support-panel"
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg transition-colors hover:bg-primary/85 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <MessageCircle className="size-4" />
      </button>
    </div>
  )
}