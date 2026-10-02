/* Used wherever the page shows something that isn't built yet, so the label
   reads the same in every section. */
function ComingSoon({ className = '' }: { className?: string }) {
  return (
    <span
      className={`rounded-full border border-accent-violet/30 bg-accent-violet/10 px-2 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-accent-violet uppercase ${className}`}
    >
      Coming soon
    </span>
  )
}

export default ComingSoon
