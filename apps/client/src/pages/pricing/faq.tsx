const faqs = [
  {
    q: 'What happens when I run out of tutor messages?',
    a: "The game carries on exactly as before — you can still play, take moves back, and see which moves the engine thought were mistakes. Only the tutor's answers pause until the month rolls over, or until you upgrade.",
  },
  {
    q: 'Is the AI weaker on the free plan?',
    a: 'No. Both plans use the same models and the same Stockfish engine. Pro searches deeper when it classifies your moves, which makes the blunder detection more exact, but nothing is dumbed down for free accounts.',
  },
  {
    q: 'Can I cancel?',
    a: 'Any time, from this page. Your Pro features stay on until the end of the period you have already paid for, and nothing renews after that.',
  },
  {
    q: 'What is the difference between monthly and quarterly?',
    a: 'Nothing but the billing cycle and the price. Quarterly is one payment every three months and works out cheaper per month.',
  },
  {
    q: 'How are payments handled?',
    a: 'Through Paystack. Card details are entered on their checkout page and never touch this app — it only ever sees whether a payment succeeded.',
  },
]

function Faq() {
  return (
    <div className="mt-20">
      <h2 className="text-center text-2xl font-bold tracking-tight text-foreground">
        Questions
      </h2>

      <div className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-2">
        {faqs.map(({ q, a }) => (
          <div key={q} className="rounded-2xl border border-border bg-card p-6">
            <h3 className="text-sm font-semibold text-foreground">{q}</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{a}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

export default Faq
