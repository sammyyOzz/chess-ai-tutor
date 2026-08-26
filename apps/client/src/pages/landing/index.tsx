import { usePageTitle } from '@/hooks/use-page-title'
import Navbar from './navbar'
import HeroSection from './hero-section'
import StatsBar from './stats-bar'
import FeaturesSection from './features-section'
import ShowcaseSection from './showcase-section'
import CtaSection from './cta-section'
import Footer from './footer'

function LandingPage() {
  usePageTitle('AI Chess — Play Stockfish Online With an AI Chess Tutor')

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <HeroSection />
        <StatsBar />
        <FeaturesSection />
        <ShowcaseSection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  )
}

export default LandingPage
