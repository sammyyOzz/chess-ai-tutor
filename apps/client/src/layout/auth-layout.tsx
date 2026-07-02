function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen">
      <div className="hidden w-1/2 bg-gray-100 lg:block">
      </div>

      <div className="flex w-full items-center justify-center bg-[#16213e] lg:w-1/2">
        <div className="w-full max-w-sm px-6">
          {children}
        </div>
      </div>
    </div>
  )
}

export default AuthLayout
