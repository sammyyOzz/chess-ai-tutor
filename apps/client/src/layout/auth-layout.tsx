function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <div className="hidden w-1/2 bg-linear-to-br from-[#171c3f] to-[#11162f] lg:block">
       
      </div>

      <div className="flex w-full items-center justify-center bg-background lg:w-1/2">
        <div className="w-full max-w-sm px-6">
          {children}
        </div>
      </div>
    </div>
  )
}

export default AuthLayout
