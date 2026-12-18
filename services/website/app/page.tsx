import { Architecture } from "@/components/architecture"
import { Closing, Footer } from "@/components/closing"
import { Features } from "@/components/features"
import { Hero } from "@/components/hero"
import { JustLab } from "@/components/justlab"
import { Nav } from "@/components/nav"
import { Offers } from "@/components/offers"
import { SelfHosting } from "@/components/self-hosting"
import { Showcase } from "@/components/showcase"
import { Speakers } from "@/components/speakers"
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
        <Speakers />
        <Architecture />
        <SelfHosting />
        <Offers />
        <JustLab />
        <Closing />
      </main>
      <Footer />
    </>
  )
}
