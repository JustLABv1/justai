import { Architecture } from "@/components/architecture"
import { Closing, Footer } from "@/components/closing"
import { Features } from "@/components/features"
import { Hero } from "@/components/hero"
import { JustLab } from "@/components/justlab"
import { Nav } from "@/components/nav"
import { SelfHosting } from "@/components/self-hosting"
import { Showcase } from "@/components/showcase"
import { Transcription } from "@/components/transcription"

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Showcase />
        <Features />
        <Transcription />
        <Architecture />
        <SelfHosting />
        <JustLab />
        <Closing />
      </main>
      <Footer />
    </>
  )
}
