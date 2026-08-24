export function LoadingScreen() {
  return (
    <div className="min-h-screen bg-[#0f1419] flex flex-col items-center justify-center">
      <div className="relative">
        {/* Chess piece with pulse effect */}
        <div className="text-6xl animate-bounce text-white">♟</div>
        {/* Orbiting ring */}
        <div className="absolute inset-0 -m-4">
          <div className="w-16 h-16 border-2 border-[#e2b96f] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
      <p className="mt-6 text-[#e2b96f] text-sm tracking-widest uppercase animate-pulse">
        Loading
      </p>
    </div>
  );
}

export default LoadingScreen;
